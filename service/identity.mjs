import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { RequestProblem } from '../src/contracts.mjs';

const digest = (value) => createHash('sha256').update(value).digest();
const validId = (value) =>
  typeof value === 'string' && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);

async function reserveRequest(pool, scope, limit, cooldownSeconds = 0) {
  const waitSeconds = `GREATEST(0, CEIL(EXTRACT(EPOCH FROM
    GREATEST(last_request_at + $3 * interval '1 second',
             CASE WHEN hits >= $2 THEN started_at + interval '15 minutes' END) - now())))::int`;
  const result = await pool.query(
    `
    INSERT INTO login_limits (scope, started_at, hits, last_request_at) VALUES ($1, now(), 1, now())
    ON CONFLICT (scope) DO UPDATE SET
      started_at = CASE WHEN login_limits.started_at <= now() - interval '15 minutes' THEN now() ELSE login_limits.started_at END,
      hits = CASE WHEN login_limits.started_at <= now() - interval '15 minutes' THEN 1 ELSE login_limits.hits + 1 END,
      last_request_at = now()
    WHERE (login_limits.hits < $2 OR login_limits.started_at <= now() - interval '15 minutes')
      AND ($3 = 0 OR login_limits.last_request_at IS NULL OR login_limits.last_request_at <= now() - $3 * interval '1 second')
    RETURNING ${waitSeconds} AS wait`,
    [scope, limit, cooldownSeconds],
  );
  if (result.rowCount) return result.rows[0].wait;
  const current = await pool.query(`SELECT ${waitSeconds} AS wait FROM login_limits WHERE scope = $1`, [scope, limit, cooldownSeconds]);
  const error = new RequestProblem('rate_limited', 429);
  error.retryAfter = Math.max(1, current.rows[0]?.wait ?? 1);
  throw error;
}

export async function requestCode(pool, delivery, input, peer) {
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!/^[^@\s<>,";]+@[^@\s<>,";]+\.[^@\s<>,";]+$/.test(email) || email.length > 254) {
    throw new RequestProblem('invalid_request', 400);
  }
  const peerWait = await reserveRequest(pool, 'ip-' + digest(peer).toString('hex'), 60);
  const emailWait = await reserveRequest(pool, 'mail-' + digest(email).toString('hex'), 6, 60);
  await pool.query("DELETE FROM login_limits WHERE started_at < now() - interval '1 day'");
  await pool.query('DELETE FROM login_challenges WHERE expires_at <= now()');
  const id = randomUUID();
  const code = randomBytes(8).toString('hex').toUpperCase();
  await pool.query(
    "INSERT INTO login_challenges(id,email,code_digest,expires_at) VALUES ($1,$2,$3,now()+interval '10 minutes')",
    [id, email, digest(code)],
  );
  try {
    await delivery({ email, id, code });
  } catch {
    await pool.query('DELETE FROM login_challenges WHERE id = $1', [id]);
    throw new RequestProblem('unavailable', 503);
  }
  return { challengeId: id, retryAfter: Math.max(peerWait, emailWait) };
}

export async function confirmCode(pool, input) {
  if (!validId(input?.challengeId) || typeof input.code !== 'string' || input.code.length > 64)
    throw new RequestProblem('invalid_request', 400);
  const label = typeof input.deviceLabel === 'string' ? input.deviceLabel.trim().slice(0, 80) : '';
  if (!label) throw new RequestProblem('invalid_request', 400);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'SELECT email,code_digest FROM login_challenges WHERE id=$1 AND expires_at>now() AND attempts<5 FOR UPDATE',
      [input.challengeId],
    );
    const row = result.rows[0];
    const code = input.code.replace(/[\s-]/g, '').toUpperCase();
    if (!row || !timingSafeEqual(digest(code), row.code_digest)) {
      if (row)
        await client.query('UPDATE login_challenges SET attempts=attempts+1 WHERE id=$1', [
          input.challengeId,
        ]);
      await client.query('COMMIT');
      return null;
    }
    const account = await client.query(
      'INSERT INTO accounts(id,email) VALUES($1,$2) ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id',
      [randomUUID(), row.email],
    );
    const accountId = account.rows[0].id;
    const deviceId = randomUUID();
    const token = randomBytes(32).toString('base64url');
    await client.query(
      "INSERT INTO device_sessions(id,account_id,label,token_digest,expires_at) VALUES($1,$2,$3,$4,now()+interval '30 days')",
      [deviceId, accountId, label, digest(token)],
    );
    await client.query('DELETE FROM login_challenges WHERE id=$1', [input.challengeId]);
    await client.query('COMMIT');
    return { accountId, deviceId, token };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function currentDevice(pool, token) {
  if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return null;
  const result = await pool.query(
    `SELECT accounts.id AS "accountId", accounts.email, device_sessions.id AS "deviceId"
    FROM device_sessions JOIN accounts ON accounts.id=device_sessions.account_id
    WHERE token_digest=$1 AND expires_at>now()`,
    [digest(token)],
  );
  return result.rows[0] ?? null;
}

export async function devices(pool, accountId) {
  const result = await pool.query(
    'SELECT id,label,created_at AS "createdAt" FROM device_sessions WHERE account_id=$1 AND expires_at>now() ORDER BY created_at DESC',
    [accountId],
  );
  return result.rows;
}

export async function revokeDevice(pool, accountId, id) {
  if (!validId(id)) throw new RequestProblem('invalid_request', 400);
  await pool.query('DELETE FROM device_sessions WHERE account_id=$1 AND id=$2', [accountId, id]);
}
