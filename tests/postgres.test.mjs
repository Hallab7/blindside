import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createServer } from 'node:http';
import { applicationApi } from '../service/api.mjs';
import { migrate } from '../service/bootstrap.mjs';
import { requestCode, confirmCode } from '../service/identity.mjs';
import { submitSession } from '../clients/web/submit-session.ts';

test('HTTP retry survives lost acknowledgement, restart and concurrent submissions', async (t) => {
  const url = process.env.BLINDSIDE_TEST_DATABASE_URL;
  assert.ok(url, 'Run npm run test:local or supply an isolated BLINDSIDE_TEST_DATABASE_URL.');
  const schema = 'contract_' + randomUUID().replaceAll('-', '');
  const pool = new pg.Pool({ connectionString: url, options: '-c search_path=' + schema });
  let server;
  t.after(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    try {
      await pool.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    } finally {
      await pool.end();
    }
  });
  await pool.query('CREATE SCHEMA ' + schema);
  const client = await pool.connect();
  try {
    await migrate(client);
  } finally {
    client.release();
  }
  async function device(email) {
    let message;
    const { challengeId } = await requestCode(
      pool,
      (value) => {
        message = value;
      },
      { email },
      'fixture',
    );
    return confirmCode(pool, { challengeId, code: message.code, deviceLabel: 'Contract reader' });
  }
  const a = await device('first@example.test');
  const b = await device('second@example.test');
  const start = async () => {
    server = createServer(
      applicationApi({ pool, config: { profile: 'verification' }, origin: 'http://127.0.0.1' }),
    );
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  };
  await start();
  const command = JSON.parse(readFileSync('contracts/fixtures/create-session.json', 'utf8'));
  async function post(body, token = a.token) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/v1/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  assert.equal((await post(command, 'unknown')).status, 401);
  const endpoint = () => new URL('http://127.0.0.1:' + server.address().port + '/v1/sessions');
  let receiptAtServer;
  const interrupted = await submitSession(command, endpoint(), a.token, async (...args) => {
    const response = await fetch(...args);
    assert.equal(response.status, 201);
    receiptAtServer = await response.json();
    throw new TypeError('Simulated response lost between service and client');
  });
  assert.deepEqual(interrupted, { state: 'pending', command, reason: 'unavailable' });
  await new Promise((resolve) => server.close(resolve));
  await start();
  const retry = await submitSession(interrupted.command, endpoint(), a.token);
  assert.deepEqual(retry, { state: 'accepted', receipt: receiptAtServer });
  const replays = await Promise.all(Array.from({ length: 8 }, () => post(command)));
  for (const result of replays) {
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, receiptAtServer);
  }
  const changes = await pool.query('SELECT cursor FROM session_changes WHERE owner_id = $1', [a.accountId]);
  assert.deepEqual(changes.rows, [{ cursor: '1' }]);
  const pending = { ...command, operationId: 'parallel_new' };
  const race = await Promise.all(Array.from({ length: 12 }, () => post(pending)));
  assert.equal(race.filter((x) => x.status === 201).length, 1);
  for (const result of race) assert.deepEqual(result.body, race[0].body);
  const conflict = await post({ ...command, draft: { ...command.draft, title: 'Changed' } });
  assert.deepEqual(conflict, { status: 409, body: { code: 'operation_conflict' } });
  const other = await post(command, b.token);
  assert.equal(other.status, 201);
  assert.notEqual(other.body.sessionId, receiptAtServer.sessionId);
  assert.equal(other.body.changeCursor, '1');
  assert.equal((await pool.query('SELECT * FROM sessions')).rowCount, 3);
});
