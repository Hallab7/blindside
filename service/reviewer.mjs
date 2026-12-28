import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { RequestProblem } from '../src/contracts.mjs';
import { transaction } from './transaction.mjs';

export async function beginTrial(pool, config, previous) {
  if (config.profile !== 'reviewer') throw new RequestProblem('unavailable', 404);
  return transaction(pool, async (db) => {
    const fixture = await db.query('SELECT lesson_id FROM reviewer_exercise WHERE singleton FOR SHARE');
    if (!fixture.rowCount) throw new RequestProblem('unavailable', 503);
    if (previous)
      await db.query(
        'DELETE FROM accounts a USING reviewer_guests g WHERE a.id=g.account_id AND a.id=$1',
        [previous],
      );
    await db.query(
      'DELETE FROM accounts a USING reviewer_guests g WHERE a.id=g.account_id AND g.expires_at<=now()',
    );
    const account = randomUUID(),
      token = randomBytes(32).toString('base64url'),
      device = randomUUID(),
      lesson = fixture.rows[0].lesson_id;
    await db.query('INSERT INTO accounts(id,email) VALUES($1,$2)', [
      account,
      account + '@sandbox.invalid',
    ]);
    await db.query("INSERT INTO reviewer_guests VALUES($1,$2,now()+interval '30 minutes')", [
      account,
      lesson,
    ]);
    await db.query(
      "INSERT INTO device_sessions(id,account_id,label,token_digest,expires_at) VALUES($1,$2,'Reviewer browser',$3,now()+interval '30 minutes')",
      [device, account, createHash('sha256').update(token).digest()],
    );
    return { token, lesson };
  });
}
export async function activeTrial(pool, owner) {
  return (
    await pool.query(
      'SELECT lesson_id AS lesson FROM reviewer_guests WHERE account_id=$1 AND expires_at>now()',
      [owner],
    )
  ).rows[0];
}
