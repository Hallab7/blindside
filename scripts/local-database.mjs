import { readFileSync, writeFileSync, mkdirSync, existsSync, openSync, closeSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import { environment, profiles } from '../service/environment.mjs';
import { openEnvironment } from '../service/bootstrap.mjs';

const [action = 'up', profile = 'development'] = process.argv.slice(2);
if (!profiles.includes(profile) || !['up', 'down'].includes(action)) {
  throw new Error('Usage: node scripts/local-database.mjs up|down development|verification|pilot|reviewer');
}
const base = resolve('.local', profile);
const data = join(base, 'pgdata');
const envFile = join(base, 'service.env');
const role = 'blindside_' + profile;
const port = 55432 + profiles.indexOf(profile);
mkdirSync(base, { recursive: true, mode: 0o700 });
const output = join(base, 'postgres-control.log');
function pgTool(name, args, allowFailure = false) {
  const fd = openSync(output, 'a', 0o600);
  try {
    const result = spawnSync(process.env.PG_BIN ? join(process.env.PG_BIN, name) : name, args, {
      stdio: ['ignore', fd, fd],
      windowsHide: true,
    });
    if (result.error) throw result.error;
    if (result.status && !allowFailure) throw new Error(name + ' failed. Inspect ' + output);
    return result.status;
  } finally {
    closeSync(fd);
  }
}

if (action === 'down') {
  if (existsSync(join(data, 'postmaster.pid'))) pgTool('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
} else {
  const adminSecret = join(base, 'local-admin');
  if (!existsSync(adminSecret))
    writeFileSync(adminSecret, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  const adminPassword = readFileSync(adminSecret, 'utf8');
  if (!existsSync(join(data, 'PG_VERSION'))) {
    pgTool('initdb', [
      '-D',
      data,
      '-U',
      'local_operator',
      '--pwfile',
      adminSecret,
      '-A',
      'scram-sha-256',
      '--no-locale',
      '-E',
      'UTF8',
    ]);
  }
  if (pgTool('pg_ctl', ['-D', data, 'status'], true) !== 0) {
    pgTool('pg_ctl', [
      '-D',
      data,
      '-l',
      join(base, 'postgres.log'),
      '-o',
      '-h 127.0.0.1 -p ' + port,
      '-w',
      'start',
    ]);
  }
  const appSecret = join(base, 'local-service');
  if (!existsSync(appSecret))
    writeFileSync(appSecret, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  const password = readFileSync(appSecret, 'utf8');
  if (!/^[0-9a-f]{64}$/.test(password)) throw new Error('Invalid local service credential file.');
  const admin = new pg.Client({
    host: '127.0.0.1',
    port,
    user: 'local_operator',
    database: 'postgres',
    password: adminPassword,
  });
  await admin.connect();
  try {
    // Identifiers come only from the closed profile set. Use PostgreSQL's own literal quoting for passwords.
    const found = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role]);
    if (!found.rowCount) {
      const escaped = await admin.query('SELECT quote_literal($1) AS value', [password]);
      await admin.query('CREATE ROLE ' + role + ' LOGIN PASSWORD ' + escaped.rows[0].value);
    }
    const db = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [role]);
    if (!db.rowCount) await admin.query('CREATE DATABASE ' + role + ' OWNER ' + role);
    await admin.query('REVOKE CONNECT ON DATABASE ' + role + ' FROM PUBLIC');
  } finally {
    await admin.end();
  }
  const config = {
    BLINDSIDE_ENV: profile,
    BLINDSIDE_DATABASE_URL: 'postgresql://' + role + ':' + password + '@127.0.0.1:' + port + '/' + role,
    BLINDSIDE_PRIVATE_ROOT: resolve('.local', 'objects').replaceAll('\\', '/'),
    BLINDSIDE_PORT: String(4310 + profiles.indexOf(profile)),
  };
  const pool = await openEnvironment(environment(config));
  await pool.end();
  writeFileSync(
    envFile,
    Object.entries(config)
      .map(([k, v]) => k + '=' + JSON.stringify(v))
      .join('\n') + '\n',
    { mode: 0o600 },
  );
  console.log(
    'Local ' + profile + ' database ready. Service configuration: .local/' + profile + '/service.env',
  );
}
