import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { RequestProblem } from '../src/contracts.mjs';
import { inspectMovie } from './media-inspection.mjs';

const run = promisify(execFile);
export async function renderRange(storage, bytes, terms) {
  const folder = await mkdtemp(join(storage, 'range-'));
  try {
    const input = typeof bytes === 'string' ? bytes : join(folder, 'input.media');
    const output = join(folder, 'review.mp4');
    if (typeof bytes !== 'string') await writeFile(input, bytes, { mode: 0o600 });
    const metadata = await inspectMovie(input);
    if (terms.endMs > metadata.durationMs) throw new RequestProblem('invalid_request', 422);
    const args = [
      '-nostdin',
      '-v',
      'error',
      '-protocol_whitelist',
      'file',
      '-format_whitelist',
      'mov,matroska,webm',
      '-ss',
      String(terms.startMs / 1000),
      '-i',
      input,
      '-t',
      String((terms.endMs - terms.startMs) / 1000),
      '-map',
      '0:v:0',
      '-map_metadata',
      '-1',
      '-map_chapters',
      '-1',
      '-vf',
      "scale='min(1280,iw)':-2:force_divisible_by=2",
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
    ];
    if (terms.audio) args.push('-map', '0:a:0?', '-c:a', 'aac');
    else args.push('-an');
    args.push('-threads', '2', '-movflags', '+faststart', '-fs', String(32 * 1024 ** 2 + 1), '-progress', 'pipe:1', output);
    const { stdout } = await run(process.env.BLINDSIDE_FFMPEG || 'ffmpeg', args, {
      timeout: 120000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    });
    if (!/^frame=[1-9]\d*$/m.test(stdout)) throw new RequestProblem('invalid_request', 422);
    if ((await stat(output)).size > 32 * 1024 * 1024) throw new RequestProblem('quota_exceeded', 413);
    return await readFile(output);
  } catch (error) {
    if (error instanceof RequestProblem) throw error;
    throw new RequestProblem(
      error.code === 'ENOENT' ? 'unavailable' : 'invalid_request',
      error.code === 'ENOENT' ? 503 : 422,
    );
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
