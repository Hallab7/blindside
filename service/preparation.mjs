import { randomUUID } from 'node:crypto';
import { SpritesClient } from '@fly/sprites';
import { RequestProblem } from '../src/contracts.mjs';
import { validId } from './workspace.mjs';
import { lessonVisibility } from './lessons.mjs';
import { transaction } from './transaction.mjs';

const invalid = () => {
  throw new RequestProblem('invalid_request', 400);
};

async function candidates(db, owner) {
  return (
    await db.query(
      `SELECT l.id,l.question, l.source_id AS source,
    (l.command->>'startMs')::int AS start,(l.command->>'endMs')::int AS finish,
    (a.id IS NOT NULL OR l.author_id=$1) AS rehearsal
    FROM lessons l LEFT JOIN lesson_attempts a ON a.lesson_id=l.id AND a.account_id=$1
    WHERE ${lessonVisibility} AND NOT EXISTS(SELECT 1 FROM preparation_dismissals d WHERE d.owner_id=$1 AND d.lesson_id=l.id)
    AND NOT EXISTS(SELECT 1 FROM lesson_responses r WHERE r.lesson_id=l.id AND r.account_id=$1 AND r.status='declined')
    ORDER BY rehearsal,l.version DESC,l.id LIMIT 100`,
      [owner],
    )
  ).rows;
}

// Pure and self-contained so the same selection rule can execute on a personal Sprite.
export function chooseReps(rows) {
  const accepted = [];
  let remaining = 300000;
  for (const row of rows) {
    const duration = row.finish - row.start;
    if (
      duration <= 0 ||
      duration > remaining ||
      accepted.some(
        (other) => other.source === row.source && other.start < row.finish && row.start < other.finish,
      )
    )
      continue;
    accepted.push(row);
    remaining -= duration;
    if (accepted.length === 3) break;
  }
  return accepted.map((row) => row.id);
}

export async function personalSprite(owner) {
  if (!process.env.SPRITES_TOKEN) throw new Error('Provider unavailable');
  const client = new SpritesClient(process.env.SPRITES_TOKEN, { timeout: 30000 });
  const name = 'bs-' + owner.replaceAll('-', '');
  let sprite;
  try {
    sprite = await client.getSprite(name);
  } catch (error) {
    if (error.statusCode !== 404) throw error;
    try {
      sprite = await client.createSprite(name);
    } catch (createError) {
      if (createError.statusCode !== 409) throw createError;
      sprite = await client.getSprite(name);
    }
  }
  return sprite;
}

async function onSprite(owner, rows) {
  const sprite = await personalSprite(owner);
  const code =
    "const fs=require('node:fs');const choose=" +
    chooseReps.toString() +
    ";process.stdout.write(JSON.stringify(choose(JSON.parse(fs.readFileSync(0,'utf8')))))";
  const input = rows.map(({ id, source, start, finish }) => ({ id, source, start, finish }));
  const result = await sprite.execFile('node', ['-e', code], {
    input: JSON.stringify(input),
    timeout: 30000,
    maxBuffer: 1024,
  });
  const ids = JSON.parse(result.stdout);
  if (result.exitCode !== 0 || JSON.stringify(ids) !== JSON.stringify(chooseReps(rows)))
    throw new Error('Unconfirmed result');
  return ids;
}

export async function prepareNext(pool) {
  const lease = randomUUID();
  const task = (
    await pool.query(
      `UPDATE preparation_settings SET lease=$1,lease_until=now()+interval '2 minutes',state='running'
    WHERE owner_id=(SELECT owner_id FROM preparation_settings WHERE enabled AND next_run<=now() AND (lease_until IS NULL OR lease_until<now())
    ORDER BY next_run LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING owner_id,runtime,revision`,
      [lease],
    )
  ).rows[0];
  if (!task) return false;
  const owner = task.owner_id;
  try {
    const rows = await candidates(pool, owner);
    const selected = task.runtime === 'sprite' ? await onSprite(owner, rows) : chooseReps(rows);
    await transaction(pool, async (db) => {
      const current = new Set((await candidates(db, owner)).map((r) => r.id));
      await db.query(
        `UPDATE preparation_settings SET selected=$4,state='ready',last_run=now(),next_run=now()+interval '1 day',lease=NULL,lease_until=NULL
        WHERE owner_id=$1 AND revision=$2 AND lease=$3 AND enabled`,
        [owner, task.revision, lease, selected.filter((id) => current.has(id))],
      );
    });
  } catch {
    await pool.query(
      `UPDATE preparation_settings SET state='unavailable',selected='{}',lease=NULL,lease_until=NULL,
      next_run=now()+interval '1 hour' WHERE owner_id=$1 AND lease=$2`,
      [owner, lease],
    );
  }
  return true;
}

export async function preparation(pool, owner) {
  const row = (
    await pool.query(
      'SELECT enabled,runtime,state,next_run AS "nextRun",last_run AS "lastRun",selected FROM preparation_settings WHERE owner_id=$1',
      [owner],
    )
  ).rows[0];
  const eligible = await candidates(pool, owner);
  const memories = (
    await pool.query(
      `SELECT c.id,c.instruction,c.lesson_id AS "lessonId",m.expires_at AS "expiresAt"
    FROM remembered_cues m JOIN practice_cues c ON c.id=m.cue_id AND c.player_id=m.owner_id
    WHERE m.owner_id=$1 AND NOT c.retired AND m.expires_at>now() AND
    (c.lesson_id IS NULL OR EXISTS(SELECT 1 FROM lessons l WHERE l.id=c.lesson_id AND ${lessonVisibility})) ORDER BY c.due_at`,
      [owner],
    )
  ).rows;
  const { selected = [], ...settings } = row || { enabled: false, state: 'paused', runtime: 'local' };
  return {
    ...settings,
    spriteAvailable: !!process.env.SPRITES_TOKEN,
    memories,
    decisions: eligible
      .filter((r) => selected.includes(r.id))
      .map(({ id, question, rehearsal }) => ({ id, question, rehearsal })),
  };
}

export async function changePreparation(pool, owner, input) {
  if (input?.action === 'schedule') {
    const date = new Date(input.nextRun);
    if (
      !['local', 'sprite'].includes(input.runtime) ||
      typeof input.enabled !== 'boolean' ||
      !Number.isFinite(date.getTime())
    )
      invalid();
    if (input.enabled && input.runtime === 'sprite' && !process.env.SPRITES_TOKEN)
      throw new RequestProblem('unavailable', 503);
    await pool.query(
      `INSERT INTO preparation_settings(owner_id,enabled,runtime,next_run,state) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(owner_id) DO UPDATE SET enabled=excluded.enabled,runtime=excluded.runtime,next_run=excluded.next_run,
      lease=NULL,lease_until=NULL,selected='{}',state=excluded.state,revision=preparation_settings.revision+1`,
      [owner, input.enabled, input.runtime, date, input.enabled ? 'scheduled' : 'paused'],
    );
  } else if (input?.action === 'dismiss' && validId(input.id)) {
    await pool.query(
      `INSERT INTO preparation_dismissals SELECT $1,l.id FROM lessons l WHERE l.id=$2 AND ${lessonVisibility} ON CONFLICT DO NOTHING`,
      [owner, input.id],
    );
  } else if (input?.action === 'remember' && validId(input.id)) {
    await pool.query(
      `INSERT INTO remembered_cues SELECT $1,c.id,now()+interval '30 days' FROM practice_cues c WHERE c.id=$2 AND c.player_id=$1 AND NOT retired
      ON CONFLICT(owner_id,cue_id) DO UPDATE SET expires_at=excluded.expires_at`,
      [owner, input.id],
    );
  } else if (input?.action === 'forget' && validId(input.id)) {
    await pool.query('DELETE FROM remembered_cues WHERE owner_id=$1 AND cue_id=$2', [owner, input.id]);
  } else invalid();
  return preparation(pool, owner);
}
