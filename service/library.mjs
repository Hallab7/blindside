import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lessonVisibility, lessonsFor } from './lessons.mjs';
import { privateClip, validId } from './workspace.mjs';
import { inspectMovie } from './media-inspection.mjs';
import { RequestProblem } from '../src/contracts.mjs';
import { sourceAt } from '../src/alignment.mjs';

const run = promisify(execFile);
const missing = () => {
  throw new RequestProblem('unavailable', 404);
};
const invalid = () => {
  throw new RequestProblem('invalid_request', 400);
};
const fields = ['search', 'period', 'role', 'pressure', 'status'];
export async function library(pool, owner) {
  const films = (
    await pool.query(
      `SELECT s.id AS "sessionId",s.draft->>'title' AS session,n.id AS "sourceId",n.origin,
    m.data->>'durationMs' AS "durationMs",count(DISTINCT l.id)::int AS decisions FROM sessions s
    JOIN notebook_sources n ON n.session_id=s.id AND n.owner_id=s.owner_id LEFT JOIN original_metadata m ON m.source_id=n.id
    LEFT JOIN lessons l ON l.source_id=n.id AND ${lessonVisibility}
    WHERE s.owner_id=$1::text GROUP BY s.id,n.id,n.origin,m.data ORDER BY s.draft->>'title',n.id`,
      [owner],
    )
  ).rows;
  const marks = (
    await pool.query(
      `SELECT p.session_id AS "sessionId",p.id AS "periodId",p.name AS period,k.id,k.role,k.pressure,k.label,k.offset_ms AS "offsetMs"
    FROM sideline_marks k JOIN match_periods p ON p.id=k.period_id JOIN sessions s ON s.id=p.session_id
    WHERE s.owner_id=$1 AND NOT k.withdrawn ORDER BY p.sequence,k.offset_ms`,
      [owner],
    )
  ).rows;
  const views = (
    await pool.query('SELECT id,name,filters FROM library_views WHERE owner_id=$1 ORDER BY name', [
      owner,
    ])
  ).rows;
  const allowed = await lessonsFor(pool, owner),
    ids = new Set(allowed.map((l) => l.id));
  const playlists = (
    await pool.query(
      'SELECT id,name,lessons FROM practice_playlists WHERE owner_id=$1 ORDER BY updated_at DESC',
      [owner],
    )
  ).rows;
  return {
    films,
    marks,
    views,
    lessons: allowed,
    playlists: playlists.map((p) => ({ ...p, lessons: p.lessons.filter((id) => ids.has(id)) })),
  };
}
export async function updateLibrary(pool, owner, input) {
  if (
    !validId(input?.id) ||
    typeof input.name !== 'string' ||
    !input.name.trim() ||
    input.name.length > 100
  )
    invalid();
  let result;
  if (input.action === 'save filters') {
    if (
      !input.filters ||
      Array.isArray(input.filters) ||
      Object.entries(input.filters).some(
        ([key, value]) => !fields.includes(key) || typeof value !== 'string' || value.length > 120,
      )
    )
      invalid();
    result = await pool.query(
      `INSERT INTO library_views VALUES($1,$2,$3,$4)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,filters=excluded.filters WHERE library_views.owner_id=excluded.owner_id RETURNING id`,
      [owner, input.id, input.name.trim(), input.filters],
    );
  } else if (input.action === 'playlist') {
    if (
      !Array.isArray(input.lessons) ||
      input.lessons.length > 100 ||
      !input.lessons.every(validId) ||
      new Set(input.lessons).size !== input.lessons.length
    )
      invalid();
    const allowed = new Set((await lessonsFor(pool, owner)).map((l) => l.id));
    if (input.lessons.some((id) => !allowed.has(id))) missing();
    result = await pool.query(
      `INSERT INTO practice_playlists(owner_id,id,name,lessons) VALUES($1,$2,$3,$4)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,lessons=excluded.lessons,updated_at=now() WHERE practice_playlists.owner_id=excluded.owner_id RETURNING id`,
      [owner, input.id, input.name.trim(), input.lessons],
    );
  } else invalid();
  if (!result.rowCount) throw new RequestProblem('operation_conflict', 409);
  return result.rows[0];
}
async function original(pool, storage, owner, id) {
  const clip = await privateClip(pool, storage, owner, id);
  if (!clip.path) missing();
  return clip;
}
export async function sampleFrames(pool, storage, owner, id) {
  const clip = await original(pool, storage, owner, id);
  const metadata = await inspectMovie(clip.path);
  const frames = [];
  for (const fraction of [0.08, 0.24, 0.4, 0.56, 0.72, 0.88]) {
    const ms = Math.floor(metadata.durationMs * fraction);
    const { stdout } = await run(
      process.env.BLINDSIDE_FFMPEG || 'ffmpeg',
      [
        '-v',
        'error',
        '-protocol_whitelist',
        'file',
        '-ss',
        String(ms / 1000),
        '-i',
        clip.path,
        '-map',
        '0:v:0',
        '-frames:v',
        '1',
        '-vf',
        'scale=224:126:force_original_aspect_ratio=decrease',
        '-an',
        '-c:v',
        'mjpeg',
        '-f',
        'image2pipe',
        'pipe:1',
      ],
      { encoding: 'buffer', timeout: 20000, maxBuffer: 256 * 1024, windowsHide: true },
    );
    if (stdout.length) frames.push({ ms, image: stdout.toString('base64') });
  }
  await original(pool, storage, owner, id);
  return { durationMs: metadata.durationMs, frames };
}
export async function momentSuggestions(pool, owner, source) {
  if (!validId(source)) missing();
  const raw = await pool.query('SELECT session_id FROM notebook_sources WHERE id=$1 AND owner_id=$2', [
    source,
    owner,
  ]);
  if (!raw.rowCount) missing();
  const session = raw.rows[0].session_id;
  const marks = (
    await pool.query(
      `SELECT m.id,m.offset_ms,m.label,m.period_id,p.name AS period FROM sideline_marks m JOIN match_periods p ON p.id=m.period_id
    WHERE p.session_id=$1 AND NOT m.withdrawn ORDER BY p.sequence,m.offset_ms`,
      [session],
    )
  ).rows;
  const maps = (
    await pool.query(
      `SELECT a.* FROM angle_maps a JOIN notebook_sources x ON x.id=a.source_a JOIN notebook_sources y ON y.id=a.source_b
    WHERE a.session_id=$1 AND $2 IN (a.source_a,a.source_b) ORDER BY a.revision DESC`,
      [session, source],
    )
  ).rows;
  const old = (
    await pool.query('SELECT * FROM source_preparations WHERE owner_id=$1 AND source_id=$2', [
      owner,
      source,
    ])
  ).rows;
  return marks
    .map((mark) => {
      const map = maps.find((m) => m.period_id === mark.period_id);
      const left = map?.source_a === source,
        track = left ? map?.command.a : map?.command.b;
      const t = map?.result.verified
        ? sourceAt(left ? map.result.left : map.result.right, mark.offset_ms * 1000) / 1000
        : null;
      const valid =
        t !== null &&
        t >= 0 &&
        t < track.durationUs / 1000 &&
        !track.gaps?.some(([a, b]) => a <= t * 1000 && t * 1000 < b);
      const revision = [mark.offset_ms, map?.id ?? 'unmapped'].join('/');
      const saved = old.find((r) => r.mark_id === mark.id && r.source_revision === revision);
      return {
        markId: mark.id,
        label: mark.label,
        period: mark.period,
        offsetMs: mark.offset_ms,
        revision,
        startMs: saved?.start_ms ?? (valid ? Math.max(0, Math.floor(t) - 3000) : null),
        endMs:
          saved?.end_ms ??
          (valid ? Math.min(Math.floor(track.durationUs / 1000), Math.ceil(t) + 2000) : null),
        rejected: saved?.rejected ?? false,
      };
    })
    .filter((s) => !s.rejected);
}
export async function editMoment(pool, owner, source, input) {
  if (
    !validId(input?.id) ||
    !validId(input.markId) ||
    !Number.isSafeInteger(input.startMs) ||
    !Number.isSafeInteger(input.endMs) ||
    input.startMs < 0 ||
    input.startMs >= input.endMs ||
    input.endMs > 10800000 ||
    typeof input.rejected !== 'boolean'
  )
    invalid();
  const proposal = (await momentSuggestions(pool, owner, source)).find(
    (s) => s.markId === input.markId && s.revision === input.revision,
  );
  if (!proposal) throw new RequestProblem('operation_conflict', 409);
  const result = await pool.query(
    `INSERT INTO source_preparations VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT(owner_id,source_id,mark_id,source_revision) DO UPDATE SET start_ms=excluded.start_ms,end_ms=excluded.end_ms,rejected=excluded.rejected
    WHERE source_preparations.owner_id=excluded.owner_id AND source_preparations.source_id=excluded.source_id AND source_preparations.mark_id=excluded.mark_id AND source_preparations.source_revision=excluded.source_revision RETURNING id`,
    [owner, source, input.markId, input.id, input.startMs, input.endMs, input.revision, input.rejected],
  );
  if (!result.rowCount) throw new RequestProblem('operation_conflict', 409);
  return result.rows[0];
}
