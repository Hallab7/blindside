import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { transaction } from './transaction.mjs';
import { RequestProblem } from '../src/contracts.mjs';
import { validId, listSessions } from './workspace.mjs';
import { practiceHome } from './practice.mjs';
import { lessonsFor, lessonDetail } from './lessons.mjs';

export async function recordMarker(storage, marker, db) {
  if (db) {
    await db.query('INSERT INTO removal_journal VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET marker=excluded.marker', [marker.id, marker]);
    return;
  }
  const dir = join(storage, 'removals');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const temporary = join(dir, randomUUID() + '.tmp');
  await writeFile(temporary, JSON.stringify(marker), { mode: 0o600, flag: 'wx' });
  await rename(temporary, join(dir, marker.id + '.json'));
}
function validateMarker(marker) {
  if (
    !validId(marker.id) ||
    !['account', 'camera', 'review', 'hold', 'released'].includes(marker.category)
  )
    throw new Error('Invalid removal journal');
  for (const key of ['transfers', 'jobs', 'sources'])
    if (marker[key] && (!Array.isArray(marker[key]) || marker[key].some((id) => !validId(id))))
      throw new Error('Invalid object reference');
}
async function eraseRows(db, marker) {
  const { id, category } = marker;
  if (category === 'hold' || category === 'released') {
    if (category === 'released') {
      await db.query('DELETE FROM reported_sources WHERE case_id=$1', [id]);
      return;
    }
    await db.query(
      "INSERT INTO support_cases(id,kind,reference,description,reply_to) VALUES($1,'withdrawal','','Restored source hold','') ON CONFLICT DO NOTHING",
      [id],
    );
    for (const source of marker.sources)
      await db.query('INSERT INTO reported_sources VALUES($1,$2) ON CONFLICT DO NOTHING', [source, id]);
    return;
  }
  if (category === 'camera') {
    await db.query("UPDATE camera_contributions SET state='withdrawn',private_movie=NULL WHERE id=$1", [
      id,
    ]);
    await db.query('DELETE FROM lessons WHERE source_id=$1 OR source_b=$1', [id]);
  } else if (category === 'review') {
    await db.query('UPDATE team_reviews SET withdrawn=true,movie=NULL WHERE id=$1', [id]);
    await db.query('DELETE FROM lessons WHERE team_review_id=$1 OR review_b=$1', [id]);
  } else {
    await db.query(
      'UPDATE team_workspaces SET owner_id=manager_id,operation_id=gen_random_uuid() WHERE owner_id=$1 AND manager_id<>$1',
      [id],
    );
    const email = (await db.query('SELECT email FROM accounts WHERE id=$1', [id])).rows[0]?.email;
    if (email) {
      for (const [table, column] of [
        ['login_challenges', 'email'],
        ['team_offers', 'email'],
        ['session_invitations', 'recipient_email'],
      ])
        await db.query('DELETE FROM ' + table + ' WHERE ' + column + '=$1', [email]);
      await db.query("UPDATE support_cases SET reply_to='' WHERE reply_to=$1", [email]);
    }
    await db.query('DELETE FROM lessons WHERE source_id=ANY($1::uuid[]) OR source_b=ANY($1::uuid[])', [
      marker.sources,
    ]);
    await db.query('DELETE FROM session_create_receipts WHERE owner_id=$1', [id]);
    await db.query('DELETE FROM change_heads WHERE owner_id=$1', [id]);
    await db.query('DELETE FROM sessions WHERE owner_id=$1', [id]);
    await db.query('DELETE FROM accounts WHERE id=$1', [id]);
  }
  await db.query(
    `INSERT INTO removal_records(id,category,partner_followup) VALUES($1,$2,$3)
    ON CONFLICT(id) DO NOTHING`,
    [id, category, !!marker.partnerFollowup],
  );
}
async function eraseObjects(storage, marker) {
  const targets = [
    ...(marker.jobs ?? []).map((id) => join(storage, 'review-media', id)),
    ...(marker.transfers ?? []).map((id) => join(storage, 'transfers', id)),
  ];
  if (marker.category === 'account') targets.push(join(storage, 'originals', marker.id));
  for (const target of targets) await rm(target, { recursive: true, force: true });
}
export async function closeAccount(pool, storage, actor, input) {
  if (input?.confirm !== 'DELETE' || input.email !== actor.email)
    throw new RequestProblem('invalid_request', 400);
  const marker = await transaction(pool, async (db) => {
    const id = actor.accountId;
    const recent = await db.query(
      "SELECT id FROM device_sessions WHERE account_id=$1 AND id=$2 AND created_at>now()-interval '15 minutes' FOR UPDATE",
      [id, actor.deviceId],
    );
    if (!recent.rowCount) throw new RequestProblem('unauthenticated', 401);
    await db.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE', [id]);
    const managed = await db.query(
      'SELECT 1 FROM team_workspaces w JOIN team_memberships m ON w.id=m.workspace_id WHERE w.manager_id=$1 AND m.account_id<>$1 LIMIT 1',
      [id],
    );
    if (managed.rowCount) throw new RequestProblem('operation_conflict', 409);
    const ids = async (sql) => (await db.query(sql, [id])).rows.map((r) => r.id);
    const marker = {
      category: 'account',
      id,
      sources: await ids('SELECT id FROM camera_contributions WHERE contributor_id=$1 OR host_id=$1'),
      transfers: await ids('SELECT id FROM original_uploads WHERE owner_id=$1'),
      jobs: await ids(
        'SELECT id FROM review_jobs WHERE owner_id=$1 OR source_id IN (SELECT id FROM camera_contributions WHERE contributor_id=$1)',
      ),
      partnerFollowup: !!(
        await db.query(
          "SELECT 1 FROM partner_jobs WHERE owner_id=$1 UNION ALL SELECT 1 FROM preparation_settings WHERE owner_id=$1 AND runtime='sprite' LIMIT 1",
          [id],
        )
      ).rowCount,
    };
    validateMarker(marker);
    await recordMarker(storage, marker, pool.hostedMedia ? db : null);
    await eraseRows(db, marker);
    return marker;
  });
  await eraseObjects(storage, marker);
  return { receipt: marker.id, externalRemovalPending: marker.partnerFollowup };
}
export async function rememberWithdrawal(pool, storage, category, id) {
  const marker = { id, category, jobs: [] };
  validateMarker(marker);
  if (category === 'camera')
    marker.jobs = (await pool.query('SELECT id FROM review_jobs WHERE source_id=$1', [id])).rows.map(
      (r) => r.id,
    );
  await transaction(pool, async db => {
    await recordMarker(storage, marker, pool.hostedMedia ? db : null);
    await eraseRows(db, marker);
  });
  await eraseObjects(storage, marker);
}
export async function reconcileRemovals(pool, storage) {
  if (pool.hostedMedia) {
    const {rows} = await pool.query('SELECT marker FROM removal_journal');
    for (const {marker} of rows) {
      validateMarker(marker);
      await transaction(pool, db => eraseRows(db, marker));
    }
    return;
  }
  const dir = join(storage, 'removals');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  for (const name of await readdir(dir)) {
    if (!name.endsWith('.json')) continue;
    const marker = JSON.parse(await readFile(join(dir, name), 'utf8'));
    validateMarker(marker);
    await transaction(pool, (db) => eraseRows(db, marker));
    await eraseObjects(storage, marker);
  }
}
export async function accountHistory(pool, owner) {
  const sessions = await listSessions(pool, owner),
    practice = await practiceHome(pool, owner);
  const decisions = [];
  for (const row of await lessonsFor(pool, owner)) {
    const lesson = await lessonDetail(pool, owner, row.id);
    if (lesson.response)
      decisions.push({
        id: lesson.id,
        version: lesson.version,
        choice: lesson.response.choice,
        reason: lesson.response.reason,
        reflection: lesson.reflection,
      });
  }
  const bytes = Number(
    (
      await pool.query(
        'SELECT coalesce(sum(byte_count),0) AS bytes FROM session_sources WHERE owner_id=$1',
        [owner],
      )
    ).rows[0].bytes,
  );
  return { sessions, decisions, cues: practice.cues, fieldLogs: practice.logs, originalBytes: bytes };
}
