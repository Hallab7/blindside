import { readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { reviewAsset } from './review-media.mjs';
import { validId } from './workspace.mjs';
import { RequestProblem } from '../src/contracts.mjs';

export async function readShowcase(config) {
  if (config.profile !== 'development' && config.profile !== 'verification') return null;
  try {
    const selection = JSON.parse(await readFile(join(config.storage, 'project-showcase.json'), 'utf8'));
    if (!validId(selection.job) || !validId(selection.version)) throw new Error('Invalid showcase selection.');
    return selection;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function showcaseAsset(pool, config, kind) {
  const selection = await readShowcase(config);
  if (!selection) throw new RequestProblem('unavailable', 404);
  const {rows} = await pool.query(`SELECT j.owner_id,j.duration_ms FROM review_jobs j
    JOIN session_sources s ON s.id=j.source_id AND s.owner_id=j.owner_id::text
    WHERE j.id=$1 AND j.version=$2 AND j.state='ready'`, [selection.job, selection.version]);
  if (!rows.length) throw new RequestProblem('unavailable', 404);
  const clip = await reviewAsset(pool, config.storage, rows[0].owner_id, selection.job, '720.mp4');
  if (kind === 'movie') return clip;
  if (kind === 'poster') {
    const path = join(dirname(clip.path), 'showcase-poster.jpg');
    return {path, type:'image/jpeg', size:(await stat(path)).size};
  }
  return { durationMs: rows[0].duration_ms, hasExercise: config.profile === 'development' && validId(selection.reviewerLesson) };
}
