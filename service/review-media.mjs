import { randomUUID } from 'node:crypto';
import { spawn, execFile } from 'node:child_process';
import { once } from 'node:events';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline';
import { createWriteStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { transaction } from './transaction.mjs';
import { hostedAsset, storeMedia } from './hosted-media.mjs';
import { privateClip, validId } from './workspace.mjs';
import { inspectMovie, probePath } from './media-inspection.mjs';
import { RequestProblem } from '../src/contracts.mjs';

const run = promisify(execFile);
const missing = () => {
  throw new RequestProblem('unavailable', 404);
};

export async function enqueueReview(pool, owner, source) {
  if (!validId(source)) missing();
  const result = await pool.query(
    `INSERT INTO review_jobs(id,owner_id,source_id,state)
    SELECT $1,$2,id,'queued' FROM notebook_sources WHERE id=$3 AND owner_id=($2::uuid)::text
    ON CONFLICT(owner_id,source_id) DO UPDATE SET state=CASE WHEN review_jobs.state='failed' THEN 'queued' ELSE review_jobs.state END
    RETURNING id,state`,
    [randomUUID(), owner, source],
  );
  if (!result.rowCount) missing();
  return result.rows[0];
}

async function indexFrames(input, output) {
  const child = spawn(
    probePath,
    [
      '-v',
      'error',
      '-protocol_whitelist',
      'file',
      '-select_streams',
      'v:0',
      '-show_frames',
      '-show_entries',
      'frame=best_effort_timestamp',
      '-of',
      'csv=p=0',
      input,
    ],
    { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true },
  );
  const exit = once(child, 'close');
  const writer = createWriteStream(output, { flags: 'wx', mode: 0o600 });
  const closed = once(writer, 'close');
  let count = 0;
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      const pts = line.split(',')[0].trim();
      if (!/^-?\d+$/.test(pts)) continue;
      if (!writer.write(pts + '\n')) await once(writer, 'drain');
      count++;
    }
    const [code] = await exit;
    if (code !== 0 || !count) throw new Error('Frame index unavailable');
  } finally {
    child.kill();
    writer.end();
    await closed;
  }
  return count;
}

export async function processNextReview(pool, storage, jobId = null) {
  const lease = randomUUID();
  const result = await pool.query(
    `UPDATE review_jobs SET state='running',version=NULL,frame_count=NULL,time_base=NULL,lease=$1,lease_until=now()+interval '10 minutes'
    WHERE id=(SELECT id FROM review_jobs WHERE ($2::uuid IS NULL OR id=$2) AND (state='queued' OR (state='running' AND lease_until<now()))
      ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id,source_id,owner_id`,
    [lease, jobId],
  );
  if (!result.rowCount) return false;
  const job = result.rows[0],
    folder = join(storage, 'review-media', job.id, lease);
  let keep = false;
  const heartbeat = setInterval(
    () =>
      pool
        .query(
          "UPDATE review_jobs SET lease_until=now()+interval '10 minutes' WHERE id=$1 AND lease=$2",
          [job.id, lease],
        )
        .catch(() => {}),
    60000,
  );
  heartbeat.unref();
  try {
    const media = await privateClip(pool, storage, job.owner_id, job.source_id);
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const input = media.path || join(folder, 'permitted.mp4');
    if (media.bytes) await writeFile(input, media.bytes, { mode: 0o600 });
    const metadata = await inspectMovie(input);
    // Make source-accurate stepping available while the viewing copies render.
    const frames = await indexFrames(input, join(folder, 'frames.txt'));
    async function persist(file) {
      await transaction(pool, db => storeMedia(db, job.owner_id, [job.id, lease, file].join('/'), job.id, join(folder, file)));
    }
    if (pool.hostedMedia) await persist('frames.txt');
    const indexed = await pool.query(
      `UPDATE review_jobs j SET version=$2,frame_count=$3,time_base=$4,duration_ms=$5
       WHERE id=$1 AND lease=$2 AND EXISTS(SELECT 1 FROM notebook_sources s WHERE s.id=j.source_id AND s.owner_id=j.owner_id::text)`,
      [job.id,lease,frames,metadata.timeBase,metadata.durationMs],
    );
    if (!indexed.rowCount) throw new RequestProblem('unavailable',404);
    for (const height of [360, 720]) {
      await run(
        process.env.BLINDSIDE_FFMPEG || 'ffmpeg',
        [
          '-nostdin',
          '-v',
          'error',
          '-protocol_whitelist',
          'file',
          '-i',
          input,
          '-map',
          '0:v:0',
          '-an',
          '-map_metadata',
          '-1',
          '-map_chapters',
          '-1',
          '-vf',
          "scale=-2:'min(ih," + height + ")'",
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-fps_mode',
          'passthrough',
          '-threads',
          '2',
          '-movflags',
          '+faststart',
          join(folder, height + '.mp4'),
        ],
        { windowsHide: true, timeout: 3 * 3600000, maxBuffer: 1024 * 1024 },
      );
    }
    if (pool.hostedMedia) {
      await run(process.env.BLINDSIDE_FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-i', join(folder, '360.mp4'), '-frames:v', '1', '-threads', '1', join(folder, 'poster.jpg')]);
      await persist('poster.jpg');
      await persist('360.mp4');
      await persist('720.mp4');
    }
    if (media.bytes) await rm(input);
    const done = await pool.query(
      `UPDATE review_jobs j SET state='ready',version=$2,frame_count=$3,time_base=$4,duration_ms=$5,lease_until=NULL
      WHERE id=$1 AND lease=$2 AND EXISTS(SELECT 1 FROM notebook_sources s WHERE s.id=j.source_id AND s.owner_id=j.owner_id::text)`,
      [job.id, lease, frames, metadata.timeBase, metadata.durationMs],
    );
    keep = done.rowCount === 1;
    if (!keep) throw new RequestProblem('unavailable', 404);
  } catch (error) {
    await pool.query('UPDATE review_jobs SET state=$3,lease_until=NULL WHERE id=$1 AND lease=$2', [
      job.id,
      lease,
      error.status === 404 ? 'blocked' : 'failed',
    ]);
  } finally {
    clearInterval(heartbeat);
    if (pool.hostedMedia && !keep) await pool.query('DELETE FROM media_objects WHERE review_id=$1 AND starts_with(object_key,$2)', [job.id, job.id + '/' + lease + '/']);
    if (pool.hostedMedia || !keep) await rm(folder, { recursive: true, force: true });
  }
  return true;
}

export async function reviewAsset(pool, storage, owner, id, file) {
  if (!validId(id)) missing();
  const result = await pool.query(
    `SELECT j.id,j.state,j.version,j.frame_count AS "frameCount",j.time_base AS "timeBase",
      j.duration_ms AS "durationMs",s.session_id AS "sessionId"
    FROM review_jobs j JOIN notebook_sources s ON s.id=j.source_id AND s.owner_id=j.owner_id::text WHERE j.owner_id=$1 AND j.id=$2`,
    [owner, id],
  );
  if (!result.rowCount) missing();
  const info = result.rows[0];
  if (!file) return info;
  const runningIndex = file === 'frames.txt' && info.state === 'running' && info.version;
  if ((!runningIndex && info.state !== 'ready') || !['360.mp4', '720.mp4', 'frames.txt'].includes(file)) missing();
  if (pool.hostedMedia) return hostedAsset(pool, owner, [id, info.version, file].join('/'), file === 'frames.txt' ? 'text/plain' : 'video/mp4', false);
  const path = join(storage, 'review-media', id, info.version, file);
  return {
    path,
    type: file === 'frames.txt' ? 'text/plain' : 'video/mp4',
    size: (await stat(path)).size,
  };
}

export async function purgeRevokedReviews(pool, storage) {
  const result =
    await pool.query(`UPDATE review_jobs j SET state='blocked' WHERE state='ready' AND NOT EXISTS
    (SELECT 1 FROM notebook_sources s WHERE s.id=j.source_id AND s.owner_id=j.owner_id::text) RETURNING j.id,j.version`);
  if (pool.hostedMedia) await pool.query(
    `DELETE FROM media_objects o USING review_jobs j WHERE o.review_id=j.id AND
     (j.state IN ('blocked','failed') OR (split_part(o.object_key,'/',2) IS DISTINCT FROM j.version::text
      AND split_part(o.object_key,'/',2) IS DISTINCT FROM j.lease::text))`);
  for (const item of result.rows)
    await rm(join(storage, 'review-media', item.id, item.version), { recursive: true, force: true });
}
