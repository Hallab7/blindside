import { randomUUID } from 'node:crypto';
import { validateSessionCommand, RequestProblem } from '../src/contracts.mjs';

// The caller supplies the principal resolved by authentication, never a request-body owner.
export async function createSession(pool, principal, input) {
  if (!principal) throw new RequestProblem('unauthenticated', 401);
  const command = validateSessionCommand(input);
  if (command.draft.playbackNotes?.length) throw new RequestProblem('invalid_request', 400);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('INSERT INTO change_heads(owner_id) VALUES ($1) ON CONFLICT DO NOTHING', [principal]);
    await client.query('SELECT last_cursor FROM change_heads WHERE owner_id = $1 FOR UPDATE', [principal]);
    const prior = await client.query(
      'SELECT receipt, command = $3::jsonb AS matches FROM session_create_receipts WHERE owner_id = $1 AND operation_id = $2',
      [principal, command.operationId, command],
    );
    if (prior.rowCount) {
      if (!prior.rows[0].matches) throw new RequestProblem('operation_conflict', 409);
      await client.query('COMMIT');
      return { status: 200, receipt: prior.rows[0].receipt };
    }
    const id = randomUUID();
    const head = await client.query(
      'UPDATE change_heads SET last_cursor = last_cursor + 1 WHERE owner_id = $1 RETURNING last_cursor',
      [principal],
    );
    const cursor = head.rows[0].last_cursor;
    const receipt = {
      schemaVersion: 1,
      operationId: command.operationId,
      sessionId: id,
      revision: 1,
      changeCursor: String(cursor),
    };
    await client.query('INSERT INTO sessions VALUES ($1, $2, 1, $3)', [id, principal, command.draft]);
    await client.query('INSERT INTO session_changes VALUES ($1, $2, $3, 1)', [principal, cursor, id]);
    await client.query('INSERT INTO session_create_receipts VALUES ($1, $2, $3, $4)', [
      principal,
      command.operationId,
      command,
      receipt,
    ]);
    await client.query('COMMIT');
    return { status: 201, receipt };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
