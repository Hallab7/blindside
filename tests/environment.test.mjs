import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { environment } from '../service/environment.mjs';
import { openEnvironment } from '../service/bootstrap.mjs';

test('missing and crossed environment settings fail before launch', () => {
  assert.throws(() => environment({}), /BLINDSIDE_ENV/);
  const input = { BLINDSIDE_ENV: 'pilot', BLINDSIDE_PRIVATE_ROOT: resolve('.local/objects') };
  assert.throws(() => environment(input), /BLINDSIDE_DATABASE_URL/);
  input.BLINDSIDE_DATABASE_URL = 'postgres://blindside_pilot@localhost/blindside_verification';
  assert.throws(() => environment(input), /does not match/);
  input.BLINDSIDE_DATABASE_URL = 'postgres://blindside_pilot@localhost/blindside_pilot';
  assert.throws(() => environment({ ...input, BLINDSIDE_PRIVATE_ROOT: '' }), /PRIVATE_ROOT/);
});

test('verification, pilot and reviewer have isolated database principals, records and private storage', async (t) => {
  const source = new URL(process.env.BLINDSIDE_TEST_DATABASE_URL);
  const admin = new pg.Client({ connectionString: source.toString() });
  await admin.connect();
  const dir = await mkdtemp(join(tmpdir(), 'blindside-environments-'));
  const databases = [],
    roles = [],
    pools = [];
  t.after(async () => {
    try {
      for (const pool of pools) await pool.end();
      for (const db of databases) await admin.query('DROP DATABASE ' + db);
      for (const role of roles) await admin.query('DROP ROLE ' + role);
    } finally {
      await admin.end();
      await rm(dir, { recursive: true, force: true });
    }
  });
  let verification;
  for (const stage of ['verification', 'pilot', 'reviewer']) {
    const role = 'blindside_' + stage;
    const password = randomBytes(20).toString('hex');
    // Only resources created by this run enter the cleanup list.
    await admin.query('CREATE ROLE ' + role + " LOGIN PASSWORD '" + password + "'");
    roles.push(role);
    await admin.query('CREATE DATABASE ' + role + ' OWNER ' + role);
    databases.push(role);
    await admin.query('REVOKE CONNECT ON DATABASE ' + role + ' FROM PUBLIC');
    const url = new URL(source);
    url.username = role;
    url.password = password;
    url.pathname = '/' + role;
    const config = environment({
      BLINDSIDE_ENV: stage,
      BLINDSIDE_DATABASE_URL: url.toString(),
      BLINDSIDE_PRIVATE_ROOT: dir,
    });
    const pool = await openEnvironment(config);
    pools.push(pool);
    // Restarting must not replay or alter an applied migration.
    const reopened = await openEnvironment(config);
    await reopened.end();
    if (stage === 'verification') {
      verification = url;
      await pool.query("INSERT INTO accounts(id,email) VALUES(gen_random_uuid(),'isolated@example.test')");
      await pool.query('INSERT INTO change_heads (owner_id) VALUES ($1)', ['fixture-player']);
      await writeFile(join(config.storage, 'fixture-object'), 'verification only');
    } else {
      assert.equal((await pool.query('SELECT * FROM accounts')).rowCount, 0);
      assert.equal((await pool.query('SELECT * FROM change_heads')).rowCount, 0);
      await assert.rejects(readFile(join(config.storage, 'fixture-object')), { code: 'ENOENT' });
      const crossed = new URL(verification);
      crossed.pathname = '/' + role;
      const intruder = new pg.Client({ connectionString: crossed.toString() });
      await assert.rejects(intruder.connect(), { code: '42501' });
      await intruder.end();
    }
  }
});
