import { randomUUID } from 'node:crypto';
import { RequestProblem } from '../src/contracts.mjs';
import { validId } from './workspace.mjs';

export async function issueInvitation(pool, owner, input) {
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (
    !validId(input?.sessionId) ||
    !validId(input?.operationId) ||
    !/^[^@\s<>,";]+@[^@\s<>,";]+\.[^@\s<>,";]+$/.test(email) ||
    email.length > 254
  ) {
    throw new RequestProblem('invalid_request', 400);
  }
  const result = await pool.query(
    `
    INSERT INTO session_invitations(id,owner_id,recipient_email,session_id,purpose,expires_at,operation_id)
    SELECT $1,$2::uuid,$3,id,'contribute',now()+interval '30 minutes',$5 FROM sessions WHERE id=$4 AND owner_id=($2::uuid)::text
    ON CONFLICT(owner_id,operation_id) DO UPDATE SET operation_id=excluded.operation_id
    WHERE session_invitations.session_id=excluded.session_id AND session_invitations.recipient_email=excluded.recipient_email
    RETURNING id,expires_at AS "expiresAt"`,
    [randomUUID(), owner, email, input.sessionId, input.operationId],
  );
  if (!result.rowCount) throw new RequestProblem('unavailable', 404);
  return result.rows[0];
}

export async function claimInvitation(pool, actor, id) {
  if (!validId(id)) throw new RequestProblem('unavailable', 404);
  const result = await pool.query(
    `
    UPDATE session_invitations SET claimed_by=$1
    WHERE id=$2 AND recipient_email=$3 AND expires_at>now() AND (claimed_by IS NULL OR claimed_by=$1)
    RETURNING id,purpose,expires_at AS "expiresAt"`,
    [actor.accountId, id, actor.email],
  );
  if (!result.rowCount) throw new RequestProblem('unavailable', 404);
  return result.rows[0];
}
