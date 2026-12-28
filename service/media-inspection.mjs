import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffprobe from '@ffprobe-installer/ffprobe';
import { RequestProblem } from '../src/contracts.mjs';

export const probePath =
  process.env.BLINDSIDE_FFPROBE || (process.platform === 'win32' ? ffprobe.path : 'ffprobe');
const run = promisify(execFile);
export async function inspectMovie(path) {
  let details;
  try {
    const result = await run(
      probePath,
      [
        '-v',
        'error',
        '-protocol_whitelist',
        'file',
        '-format_whitelist',
        'mov,matroska,webm',
        '-show_format',
        '-show_streams',
        '-print_format',
        'json',
        path,
      ],
      { windowsHide: true, timeout: 30000, maxBuffer: 2 * 1024 * 1024 },
    );
    details = JSON.parse(result.stdout);
  } catch {
    throw new RequestProblem('invalid_request', 422);
  }
  const video = details.streams.find(
    (stream) => stream.codec_type === 'video' && !stream.disposition?.attached_pic,
  );
  const durationMs = Math.round(Number(details.format.duration) * 1000);
  if (
    !video ||
    !['h264', 'hevc', 'vp8', 'vp9'].includes(video.codec_name) ||
    !Number.isSafeInteger(durationMs) ||
    durationMs <= 0 ||
    durationMs > 180 * 60 * 1000 ||
    video.width * video.height > 8192 * 4320
  )
    throw new RequestProblem('invalid_request', 422);
  const audio = details.streams.find((stream) => stream.codec_type === 'audio');
  const rotation =
    video.side_data_list?.find((data) => data.rotation !== undefined)?.rotation ??
    Number(video.tags?.rotate || 0);
  return {
    type: details.format.format_name.includes('matroska') ? 'video/webm' : 'video/mp4',
    codec: video.codec_name,
    width: video.width,
    height: video.height,
    rotation,
    durationMs,
    timeBase: video.time_base,
    startPts: video.start_pts ?? 0,
    averageRate: video.avg_frame_rate,
    nominalRate: video.r_frame_rate,
    audio: audio?.codec_name ?? null,
    colourTransfer: video.color_transfer ?? null,
    needsTimingReview: video.avg_frame_rate !== video.r_frame_rate,
  };
}
