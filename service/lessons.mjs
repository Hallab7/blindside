import { randomUUID } from 'node:crypto';
import { RequestProblem } from '../src/contracts.mjs';
import { transaction } from './transaction.mjs';
import { privateClip, validId } from './workspace.mjs';
import { renderRange } from './render-range.mjs';
import { sourceAt } from '../src/alignment.mjs';

const invalid = () => {
  throw new RequestProblem('invalid_request', 400);
};
const missing = () => {
  throw new RequestProblem('unavailable', 404);
};
const conflict = () => {
  throw new RequestProblem('operation_conflict', 409);
};
const string = (v, n) => typeof v === 'string' && !!v.trim() && v.length <= n;
const visible = `(l.author_id=$1 OR EXISTS(SELECT 1 FROM reviewer_guests g WHERE g.account_id=$1 AND g.lesson_id=l.id AND g.expires_at>now())
 OR EXISTS(SELECT 1 FROM lesson_audience ar WHERE ar.lesson_id=l.id AND ar.account_id=$1))
 AND (l.review_b IS NULL OR EXISTS(SELECT 1 FROM team_reviews r WHERE r.id=l.review_b AND NOT r.withdrawn AND r.expires_at>now() AND r.movie IS NOT NULL))
 AND (l.team_review_id IS NULL OR EXISTS(SELECT 1 FROM team_reviews r WHERE r.id=l.team_review_id AND NOT r.withdrawn AND r.expires_at>now() AND r.movie IS NOT NULL))
 AND EXISTS(SELECT 1 FROM notebook_sources s WHERE s.id=l.source_id AND s.owner_id=l.author_id::text)
 AND (l.source_b IS NULL OR EXISTS(SELECT 1 FROM notebook_sources s WHERE s.id=l.source_b AND s.owner_id=l.author_id::text))`;

export { visible as lessonVisibility };
export async function lessonsFor(pool, actor) {
  return (
    await pool.query(
      `SELECT l.id,l.family_id AS "familyId",l.version,l.question,
    (l.author_id=$1) AS author,a.id AS "attemptId",l.command->>'dueAt' AS "dueAt" FROM lessons l
    LEFT JOIN lesson_attempts a ON a.lesson_id=l.id AND a.account_id=$1 WHERE ${visible}
    ORDER BY l.question,l.version DESC`,
      [actor],
    )
  ).rows;
}
export async function lessonDetail(pool, actor, id) {
  if (!validId(id)) missing();
  const result = await pool.query(
    `SELECT l.id,l.version,l.question,l.options,l.command->>'dueAt' AS "dueAt",(l.author_id=$1) AS author,
    a.id AS "attemptId",a.command AS response,a.rehearsal,a.reflection,CASE WHEN a.id IS NOT NULL AND (a.command->>'choice'<>'Skip' OR a.rehearsal AND a.revealed_skip) THEN l.outcome END AS outcome,
    CASE WHEN a.id IS NOT NULL AND (a.command->>'choice'<>'Skip' OR a.rehearsal AND a.revealed_skip) THEN l.source_b IS NOT NULL ELSE false END AS paired
    FROM lessons l LEFT JOIN lesson_attempts a ON l.id=a.lesson_id AND a.account_id=$1 WHERE l.id=$2 AND ${visible}`,
    [actor, id],
  );
  if (!result.rowCount) missing();
  return result.rows[0];
}

export async function publishLesson(pool, storage, author, input) {
  if (
    !validId(input?.id) ||
    !validId(input.sourceId) ||
    !string(input.question, 240) ||
    !string(input.outcome, 1500) ||
    !Array.isArray(input.options) ||
    input.options.length < 2 ||
    input.options.length > 6 ||
    !input.options.every((o) => string(o, 100)) ||
    new Set(input.options).size !== input.options.length ||
    input.reviewedPrompt !== true ||
    ![input.startMs, input.cutMs, input.endMs].every(Number.isSafeInteger) ||
    input.startMs < 0 ||
    input.startMs >= input.cutMs ||
    input.cutMs >= input.endMs ||
    input.endMs - input.startMs > 90000 ||
    (input.previousId && !validId(input.previousId)) ||
    (input.teamReviewId && !validId(input.teamReviewId)) ||
    (input.mapId && !validId(input.mapId)) ||
    (input.mapId && input.teamReviewId && !validId(input.reviewB)) ||
    (input.reviewB && (!input.teamReviewId || !input.mapId || input.reviewB === input.teamReviewId))
  )
    invalid();
  if (
    input.options.some((option) => ['skip', 'unsure'].includes(option.trim().toLowerCase())) ||
    new Set(input.options.map((o) => o.trim().toLowerCase())).size !== input.options.length
  )
    invalid();
  if (
    input.dueAt != null &&
    (typeof input.dueAt !== 'string' ||
      !Number.isFinite(Date.parse(input.dueAt)) ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(input.dueAt))
  )
    invalid();
  if (input.criterion && !input.options.includes(input.criterion)) invalid();
  if (
    input.criteria &&
    (!Array.isArray(input.criteria) ||
      input.criteria.length > input.options.length ||
      input.criteria.some((option) => !input.options.includes(option)) ||
      new Set(input.criteria).size !== input.criteria.length)
  )
    invalid();
  async function replay(client) {
    const existing = await client.query(
      'SELECT command=$3::jsonb AS same FROM lessons WHERE id=$1 AND author_id=$2',
      [input.id, author, input],
    );
    if (existing.rowCount && !existing.rows[0].same) conflict();
    return existing.rowCount > 0;
  }
  if (await replay(pool)) return { id: input.id };
  async function grant(client, id, source, read) {
    const row = (
      await client.query(
        `SELECT r.team_id,r.terms,${read ? 'r.movie' : 'r.id'} FROM team_reviews r
      JOIN notebook_sources s ON s.id=r.source_id AND s.owner_id=r.owner_id::text WHERE r.id=$1 AND r.owner_id=$2
      AND r.source_id=$3 AND NOT r.withdrawn AND r.movie IS NOT NULL AND r.expires_at>now() FOR SHARE OF r`,
        [id, author, source],
      )
    ).rows[0];
    if (!row) missing();
    return row;
  }
  async function material(client, read) {
    if (input.teamReviewId) {
      const row = await grant(client, input.teamReviewId, input.sourceId, read);
      if (input.endMs > row.terms.endMs - row.terms.startMs) invalid();
      return row.movie;
    }
    const source = await client.query('SELECT id FROM notebook_sources WHERE id=$1 AND owner_id=$2', [
      input.sourceId,
      author,
    ]);
    if (!source.rowCount) missing();
    if (read) {
      const clip = await privateClip(pool, storage, author, input.sourceId);
      return clip.bytes || clip.path;
    }
  }
  const source = await material(pool, true);
  const render = (src, startMs, endMs) => renderRange(storage, src, { startMs, endMs, audio: false });
  const approach = await render(source, input.startMs, input.cutMs);
  const reveal = await render(source, input.cutMs, input.endMs);
  let angleB = null,
    second = null;
  if (input.mapId) {
    const map = (
      await pool.query(
        `SELECT m.* FROM angle_maps m JOIN notebook_sources a ON a.id=m.source_a AND a.owner_id=$2
      JOIN notebook_sources b ON b.id=m.source_b AND b.owner_id=$2 WHERE m.id=$1 AND m.source_a=$3`,
        [input.mapId, author, input.sourceId],
      )
    ).rows[0];
    if (!map?.result.verified) conflict();
    const { command, result } = map;
    const boundary = sourceAt(result.left, command.freezeUs) / 1000;
    second = map.source_b;
    const grantA = input.teamReviewId
      ? await grant(pool, input.teamReviewId, input.sourceId, false)
      : null;
    const grantB = input.reviewB ? await grant(pool, input.reviewB, second, true) : null;
    if (
      grantA &&
      (grantA.team_id !== grantB.team_id || !grantA.terms.phaseLimited || !grantB.terms.phaseLimited)
    )
      conflict();
    const offset = grantA?.terms.startMs ?? 0;
    if (
      Math.abs(offset + input.cutMs - boundary) > 1 ||
      offset + input.startMs < sourceAt(result.left, command.startUs) / 1000 ||
      offset + input.endMs > sourceAt(result.left, command.endUs) / 1000
    )
      conflict();
    const endPeriod =
      result.left.periodUs +
      (((offset + input.endMs) * 1000 - result.left.sourceUs) * result.left.denominator) /
        result.left.numerator;
    const startB = sourceAt(result.right, command.freezeUs) / 1000,
      endB = sourceAt(result.right, Math.round(endPeriod)) / 1000;
    if (grantB) {
      if (startB < grantB.terms.startMs || endB > grantB.terms.endMs) conflict();
      angleB = await render(grantB.movie, startB - grantB.terms.startMs, endB - grantB.terms.startMs);
    } else {
      const clip = await privateClip(pool, storage, author, second);
      angleB = await render(clip.bytes || clip.path, startB, endB);
    }
  }
  return transaction(pool, async (client) => {
    await client.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE', [author]);
    if (await replay(client)) return { id: input.id };
    await material(client, false);
    if (input.reviewB) await grant(client, input.reviewB, second, false);
    if (
      second &&
      !(
        await client.query('SELECT 1 FROM notebook_sources WHERE id=$1 AND owner_id=$2', [
          second,
          author,
        ])
      ).rowCount
    )
      missing();
    let family = input.id,
      version = 1;
    if (input.previousId) {
      const old = await client.query(
        'SELECT family_id,version FROM lessons WHERE id=$1 AND author_id=$2',
        [input.previousId, author],
      );
      if (!old.rowCount) missing();
      family = old.rows[0].family_id;
      const latest = await client.query(
        'SELECT max(version) AS current FROM lessons WHERE family_id=$1',
        [family],
      );
      if (latest.rows[0].current !== old.rows[0].version) conflict();
      version = old.rows[0].version + 1;
    }
    await client.query(
      `INSERT INTO lessons VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        input.id,
        family,
        version,
        author,
        input.sourceId,
        input.teamReviewId || null,
        second,
        input.mapId || null,
        input,
        input.question.trim(),
        JSON.stringify(input.options),
        input.outcome.trim(),
        approach,
        reveal,
        angleB,
        input.reviewB || null,
      ],
    );
    await client.query(
      'INSERT INTO assigned_history(player_id,lesson_id) SELECT account_id,lesson_id FROM lesson_audience WHERE lesson_id=$1 ON CONFLICT DO NOTHING',
      [input.id],
    );
    return { id: input.id };
  });
}
export async function lessonMovie(pool, actor, id, phase) {
  const column = { approach: 'approach', reveal: 'reveal', opposite: 'angle_b' }[phase];
  if (!validId(id) || !column) missing();
  const result = await pool.query(
    `SELECT l.${column} AS movie FROM lessons l WHERE l.id=$2 AND ${visible}
    AND ($3='approach' OR EXISTS(SELECT 1 FROM lesson_attempts a WHERE a.lesson_id=l.id AND a.account_id=$1 AND (a.id IS NOT NULL AND (a.command->>'choice'<>'Skip' OR a.rehearsal AND a.revealed_skip))))`,
    [actor, id, phase],
  );
  const bytes = result.rows[0]?.movie;
  if (!bytes) missing();
  return { bytes, type: 'video/mp4', size: bytes.length };
}
export async function answerLesson(pool, actor, id, input) {
  const lesson = await lessonDetail(pool, actor, id);
  if (
    !validId(input?.id) ||
    ![...lesson.options, 'Unsure', 'Skip'].includes(input.choice) ||
    typeof input.reason !== 'string' ||
    input.reason.length > 1600 ||
    !Number.isInteger(input.confidence) ||
    input.confidence < 0 ||
    input.confidence > 5
  )
    invalid();
  const attempt = await pool.query(
    `INSERT INTO lesson_attempts(lesson_id,account_id,id,command,rehearsal)
    SELECT l.id,$1,$3,$4,(l.author_id=$1 OR EXISTS(SELECT 1 FROM lesson_attempts previous JOIN lessons familiar ON familiar.id=previous.lesson_id
      WHERE previous.account_id=$1 AND familiar.family_id=l.family_id AND familiar.id<>l.id)
      OR EXISTS(SELECT 1 FROM team_reviews r JOIN team_review_recipients s ON s.review_id=r.id
      JOIN session_sources shown ON shown.id=r.source_id
      WHERE s.account_id=$1 AND NOT coalesce((r.terms->>'phaseLimited')::boolean,false)
      AND (r.source_id IN (l.source_id,l.source_b) OR shown.digest IN (SELECT digest FROM session_sources WHERE id IN (l.source_id,l.source_b)))))
    FROM lessons l WHERE l.id=$2 AND ${visible}
    ON CONFLICT(lesson_id,account_id) DO UPDATE SET id=lesson_attempts.id WHERE lesson_attempts.id=excluded.id AND lesson_attempts.command=excluded.command
    RETURNING id,rehearsal`,
    [actor, id, input.id, input],
  );
  if (!attempt.rowCount) conflict();
  await pool.query(
    'UPDATE assigned_history SET opened=true,committed=true WHERE player_id=$1 AND lesson_id=$2',
    [actor, id],
  );
  return attempt.rows[0];
}
export async function revealSkipped(pool, actor, id) {
  await lessonDetail(pool, actor, id);
  const result = await pool.query(
    "UPDATE lesson_attempts SET rehearsal=true,revealed_skip=true WHERE lesson_id=$1 AND account_id=$2 AND command->>'choice'='Skip' RETURNING id",
    [id, actor],
  );
  if (!result.rowCount) missing();
  return result.rows[0];
}
export async function reflect(pool, actor, id, input) {
  if (!string(input?.text, 2400)) invalid();
  const detail = await lessonDetail(pool, actor, id);
  if (!detail.outcome) missing();
  const result = await pool.query(
    'UPDATE lesson_attempts SET reflection=$3 WHERE account_id=$1 AND lesson_id=$2 RETURNING id',
    [actor, id, input.text.trim()],
  );
  return result.rows[0];
}
export async function drawings(pool, actor, id, input) {
  const lesson = await lessonDetail(pool, actor, id);
  if (!lesson.outcome) missing();
  if (input) {
    if (
      !validId(input.id) ||
      !['A', 'B'].includes(input.angle) ||
      (input.angle === 'B' && !lesson.paired) ||
      !Number.isSafeInteger(input.timeMs) ||
      input.timeMs < 0 ||
      typeof input.note !== 'string' ||
      input.note.length > 300 ||
      !Array.isArray(input.points) ||
      input.points.length < 2 ||
      input.points.length > 512 ||
      input.points.some(
        (point) =>
          !Array.isArray(point) ||
          point.length !== 2 ||
          point.some((v) => !Number.isFinite(v) || v < 0 || v > 1),
      )
    )
      invalid();
    if (input.revision !== undefined && (!Number.isSafeInteger(input.revision) || input.revision < 0))
      invalid();
    const result = await pool.query(
      `INSERT INTO lesson_drawings(id,lesson_id,account_id,angle,time_ms,points,note)
      SELECT $1,$2,$3,$4,$5,$6,$7 WHERE $8::integer=0 OR EXISTS(SELECT 1 FROM lesson_drawings WHERE id=$1)
      ON CONFLICT(id) DO UPDATE SET
      points=excluded.points,note=excluded.note WHERE lesson_drawings.account_id=excluded.account_id AND lesson_drawings.lesson_id=excluded.lesson_id
      AND lesson_drawings.angle=excluded.angle AND lesson_drawings.time_ms=excluded.time_ms
      AND (lesson_drawings.revision=$8 OR (lesson_drawings.points=excluded.points AND lesson_drawings.note=excluded.note))
      RETURNING id`,
      [
        input.id,
        id,
        actor,
        input.angle,
        input.timeMs,
        JSON.stringify(input.points),
        input.note,
        input.revision ?? 0,
      ],
    );
    if (!result.rowCount) conflict();
  }
  return (
    await pool.query(
      'SELECT id,angle,time_ms AS "timeMs",points,note,revision FROM lesson_drawings WHERE lesson_id=$1 AND account_id=$2 ORDER BY id',
      [id, actor],
    )
  ).rows;
}

export async function drawingHistory(pool, actor, lesson, layer) {
  if (!validId(layer) || !(await lessonDetail(pool, actor, lesson)).outcome) missing();
  const rows = await pool.query(
    `WITH current AS (SELECT id,points,note,revision FROM lesson_drawings
    WHERE id=$1 AND account_id=$2 AND lesson_id=$3)
    SELECT revision,note,points FROM current UNION ALL
    SELECT h.revision,h.note,h.points FROM drawing_history h JOIN current d ON d.id=h.drawing_id
    ORDER BY revision DESC`,
    [layer, actor, lesson],
  );
  if (!rows.rowCount) missing();
  return rows.rows;
}
