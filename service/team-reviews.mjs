import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { RequestProblem } from '../src/contracts.mjs';
import { validId, privateClip } from './workspace.mjs';
import { transaction } from './transaction.mjs';
import { renderRange } from './render-range.mjs';
import { filmingTerms } from './contributions.mjs';

function missing() {
  throw new RequestProblem('unavailable', 404);
}

export async function publishTeamReview(pool, storage, owner, input) {
  const { teamId, sourceId, operationId, title, recipients } = input ?? {};
  if (
    ![teamId, sourceId, operationId].every(validId) ||
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 160 ||
    !Array.isArray(recipients) ||
    !recipients.length ||
    recipients.length > 100 ||
    !recipients.every(validId) ||
    new Set(recipients).size !== recipients.length
  )
    throw new RequestProblem('invalid_request', 400);
  const terms = filmingTerms(input.terms, 'named-team-recipients');
  const ordered = [...recipients].sort();
  const command = { ...terms, recipients: ordered, phaseLimited: input.phaseLimited === true };
  async function requireAuthor(client) {
    const allowed = await client.query(
      `SELECT 1 FROM team_memberships m JOIN session_sources s ON s.owner_id=m.account_id::text
      WHERE s.id=$1 AND m.account_id=$2 AND m.workspace_id=$3 AND m.role IN ('manager','coach')`,
      [sourceId, owner, teamId],
    );
    if (!allowed.rowCount) missing();
  }
  async function previous(client) {
    const receipt = await client.query(
      `SELECT id,team_id=$3 AND source_id=$4 AND title=$5 AND terms=$6::jsonb AS same
      FROM team_reviews WHERE owner_id=$1 AND operation_id=$2`,
      [owner, operationId, teamId, sourceId, title.trim(), command],
    );
    if (receipt.rowCount && !receipt.rows[0].same) throw new RequestProblem('operation_conflict', 409);
    return receipt.rows[0]?.id;
  }
  await requireAuthor(pool);
  const prior = await previous(pool);
  if (prior) return { id: prior };
  const source = await privateClip(pool, storage, owner, sourceId);
  if (source.size > 32 * 1024 * 1024) throw new RequestProblem('quota_exceeded', 413);
  const movie = await renderRange(storage, await readFile(source.path), terms);
  return transaction(pool, async (client) => {
    await client.query('SELECT id FROM team_workspaces WHERE id=$1 FOR UPDATE', [teamId]);
    await requireAuthor(client);
    const replay = await previous(client);
    if (replay) return { id: replay };
    if (Date.parse(terms.expiresAt) <= Date.now()) missing();
    const id = randomUUID();
    await client.query(
      `INSERT INTO team_reviews(id,team_id,owner_id,source_id,operation_id,title,terms,expires_at,movie)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id, teamId, owner, sourceId, operationId, title.trim(), command, terms.expiresAt, movie],
    );
    const ledger = await client.query(
      `INSERT INTO team_review_recipients(review_id,tenure_id,account_id)
      SELECT $1,tenure_id,account_id FROM team_memberships WHERE workspace_id=$2 AND account_id=ANY($3::uuid[])`,
      [id, teamId, ordered],
    );
    if (ledger.rowCount !== ordered.length) throw new RequestProblem('operation_conflict', 409);
    return { id };
  });
}

export async function availableReviews(pool, account) {
  return (
    await pool.query(
      `SELECT a.id,a.title,a.expires_at AS "expiresAt" FROM available_team_reviews a
    JOIN team_reviews r ON r.id=a.id WHERE a.account_id=$1 AND NOT coalesce((r.terms->>'phaseLimited')::boolean,false)
    ORDER BY a.expires_at,a.id`,
      [account],
    )
  ).rows;
}

export async function reviewMovie(pool, account, id) {
  if (!validId(id)) missing();
  const result = await pool.query(
    `SELECT r.movie FROM available_team_reviews a JOIN team_reviews r ON r.id=a.id
    WHERE a.id=$1 AND a.account_id=$2 AND NOT coalesce((r.terms->>'phaseLimited')::boolean,false)`,
    [id, account],
  );
  if (!result.rowCount) missing();
  const bytes = result.rows[0].movie;
  return { bytes, type: 'video/mp4', size: bytes.length };
}

export async function withdrawReview(pool, account, id) {
  if (!validId(id)) missing();
  const result = await pool.query(
    'UPDATE team_reviews SET withdrawn=true,movie=NULL WHERE id=$1 AND owner_id=$2 RETURNING id',
    [id, account],
  );
  if (!result.rowCount) missing();
  return result.rows[0];
}
