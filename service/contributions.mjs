import { createHash } from 'node:crypto';
import { RequestProblem } from '../src/contracts.mjs';
import { validId } from './workspace.mjs';
import { transaction } from './transaction.mjs';
import { renderRange } from './render-range.mjs';

const fields = `c.id,c.state,c.terms,c.expires_at AS "expiresAt",i.period,i.angle,
  c.session_id AS "sessionId",c.contributor_id AS "contributorId"`;
function missing() {
  throw new RequestProblem('unavailable', 404);
}
function invalid() {
  throw new RequestProblem('invalid_request', 400);
}
function conflict() {
  throw new RequestProblem('operation_conflict', 409);
}

export async function cameraList(pool, actor, sessionId) {
  if (sessionId && !validId(sessionId)) missing();
  const condition = sessionId ? 'c.host_id=$1 AND c.session_id=$2' : 'c.contributor_id=$1';
  const result = await pool.query(
    `SELECT ${fields} FROM camera_contributions c JOIN session_invitations i
    ON i.id=c.invitation_id WHERE ${condition} ORDER BY c.id`,
    sessionId ? [actor, sessionId] : [actor],
  );
  return result.rows;
}

export function filmingTerms(input, audience = 'session-host') {
  if (
    !input ||
    input.purpose !== 'private-training' ||
    input.audience !== audience ||
    input.adultConfirmed !== true ||
    typeof input.audio !== 'boolean' ||
    !Number.isSafeInteger(input.startMs) ||
    !Number.isSafeInteger(input.endMs) ||
    input.startMs < 0 ||
    input.endMs <= input.startMs ||
    input.endMs > 3 * 3600_000 ||
    typeof input.participants !== 'string' ||
    typeof input.venue !== 'string' ||
    !input.venue.trim() ||
    !input.participants.trim() ||
    Math.max(input.venue.length, input.participants.length) > 200
  )
    invalid();
  const expiry = Date.parse(input.expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.now() || expiry > Date.now() + 90 * 86400_000)
    invalid();
  return {
    purpose: input.purpose,
    audience: input.audience,
    adultConfirmed: true,
    audio: input.audio,
    participants: input.participants.trim(),
    venue: input.venue.trim(),
    startMs: input.startMs,
    endMs: input.endMs,
    expiresAt: new Date(expiry).toISOString(),
  };
}

export async function cameraAction(pool, account, id, input) {
  if (!validId(id)) missing();
  return transaction(pool, async (client) => {
    const found = await client.query(
      'SELECT *,expires_at>now() AS current FROM camera_contributions WHERE id=$1 AND (host_id=$2 OR contributor_id=$2) FOR UPDATE',
      [id, account],
    );
    if (!found.rowCount) missing();
    const row = found.rows[0];
    const contributor = row.contributor_id === account;
    if (input?.action === 'consent' && contributor && ['claimed', 'ready'].includes(row.state)) {
      const terms = filmingTerms(input.terms);
      if (input.sessionId !== row.session_id) conflict();
      await client.query(
        "UPDATE camera_contributions SET terms=$2,expires_at=$3,state='ready' WHERE id=$1",
        [id, terms, terms.expiresAt],
      );
      return { id, state: 'ready' };
    }
    if (input?.action === 'relabel' && contributor && ['claimed', 'ready'].includes(row.state)) {
      if (input.sessionId !== row.session_id || input.confirmed !== true) conflict();
      if ([input.period, input.angle].some((v) => typeof v !== 'string' || !v.trim() || v.length > 80))
        invalid();
      await client.query('UPDATE session_invitations SET period=$2,angle=$3 WHERE id=$1', [
        row.invitation_id,
        input.period.trim(),
        input.angle.trim(),
      ]);
      await client.query(
        "UPDATE camera_contributions SET state='claimed',terms=NULL,expires_at=NULL WHERE id=$1",
        [id],
      );
      return { id, state: 'claimed' };
    }
    if (input?.action === 'shorten' && contributor && row.current) {
      const cutoff = Date.parse(input.expiresAt);
      if (!Number.isFinite(cutoff) || cutoff > row.expires_at.getTime()) invalid();
      const iso = new Date(cutoff).toISOString();
      await client.query(
        "UPDATE camera_contributions SET expires_at=$2,terms=jsonb_set(terms,'{expiresAt}',to_jsonb($2::timestamptz)) WHERE id=$1",
        [id, iso],
      );
      return { id, state: row.state, expiresAt: iso };
    }
    if (
      input?.action === 'accept' &&
      !contributor &&
      row.current &&
      ['pending', 'accepted'].includes(row.state)
    ) {
      await client.query("UPDATE camera_contributions SET state='accepted' WHERE id=$1", [id]);
      return { id, state: 'accepted' };
    }
    const state = { withdraw: 'withdrawn', decline: 'declined', dispute: 'disputed' }[input?.action];
    if (!state || (state === 'withdrawn' && !contributor) || (state === 'declined' && contributor))
      missing();
    if (['withdrawn', 'declined', 'disputed'].includes(row.state) && row.state !== state) conflict();
    await client.query('UPDATE camera_contributions SET state=$2,private_movie=NULL WHERE id=$1', [
      id,
      state,
    ]);
    return { id, state };
  });
}

export async function cameraUpload(pool, storage, account, id, read) {
  if (!validId(id)) missing();
  const result = await pool.query(
    `SELECT terms,state,input_digest FROM camera_contributions
    WHERE id=$1 AND contributor_id=$2 AND expires_at>now() AND state IN ('ready','pending','accepted')`,
    [id, account],
  );
  if (!result.rowCount) missing();
  const before = result.rows[0];
  const bytes = await read();
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (before.state !== 'ready') {
    if (before.input_digest !== digest) conflict();
    return { id, state: before.state };
  }
  const current = await pool.query(
    "SELECT 1 FROM camera_contributions WHERE id=$1 AND state='ready' AND expires_at>now() AND terms=$2",
    [id, before.terms],
  );
  if (!current.rowCount) conflict();
  const movie = await renderRange(storage, bytes, before.terms);
  const updated = await pool.query(
    `UPDATE camera_contributions SET state='pending',private_movie=$3,input_digest=$4
    WHERE id=$1 AND contributor_id=$2 AND expires_at>now() AND state='ready' AND terms=$5 RETURNING id,state`,
    [id, account, movie, digest, before.terms],
  );
  if (!updated.rowCount) conflict();
  return updated.rows[0];
}

export async function cameraPreview(pool, account, id) {
  if (!validId(id)) missing();
  const result = await pool.query(
    `SELECT private_movie AS bytes FROM camera_contributions WHERE id=$1
    AND (host_id=$2 OR contributor_id=$2) AND expires_at>now() AND state IN ('pending','accepted') AND NOT EXISTS(SELECT 1 FROM reported_sources WHERE source_id=$1)`,
    [id, account],
  );
  if (!result.rowCount) missing();
  const bytes = result.rows[0].bytes;
  return { bytes, type: 'video/mp4', size: bytes.length };
}
