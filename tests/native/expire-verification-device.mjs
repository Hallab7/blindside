import pg from 'pg';
import assert from 'node:assert/strict';
import { environment } from '../../service/environment.mjs';

const config = environment();
assert.equal(config.profile, 'verification');
assert.equal(new URL(config.databaseUrl).hostname, '127.0.0.1');
const [deviceId, email] = process.argv.slice(2);
assert.match(email, /^android-[0-9a-f]{10}@example\.test$/);
const pool = new pg.Pool({ connectionString: config.databaseUrl });
try {
  const result = await pool.query(
    `UPDATE device_sessions SET expires_at = now() - interval '1 second'
     WHERE id = $1 AND label = 'Android'
       AND account_id = (SELECT id FROM accounts WHERE email = $2)`,
    [deviceId, email],
  );
  assert.equal(result.rowCount, 1);
} finally {
  await pool.end();
}
