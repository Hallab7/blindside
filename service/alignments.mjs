import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { alignmentResult, proposeOffset } from '../src/alignment.mjs';
import { RequestProblem } from '../src/contracts.mjs';
import { validId, privateClip } from './workspace.mjs';
import { transaction } from './transaction.mjs';
const run = promisify(execFile);
const missing = () => {
  throw new RequestProblem('unavailable', 404);
};

async function requireSources(client, owner, id, sources) {
  if (
    !validId(id) ||
    !Array.isArray(sources) ||
    sources.length !== 2 ||
    sources[0] === sources[1] ||
    !sources.every(validId)
  )
    throw new RequestProblem('invalid_request', 400);
  const found = await client.query(
    'SELECT id FROM notebook_sources WHERE owner_id=$1 AND session_id=$2 AND id=ANY($3::uuid[])',
    [owner, id, sources],
  );
  if (found.rowCount !== 2) missing();
}
export async function saveAlignment(pool, owner, session, input) {
  if (!validId(input?.id) || !validId(input?.periodId)) throw new RequestProblem('invalid_request', 400);
  return transaction(pool, async (client) => {
    await requireSources(client, owner, session, [input.a?.id, input.b?.id]);
    const p = await client.query(
      'SELECT id FROM match_periods WHERE id=$1 AND session_id=$2 FOR UPDATE',
      [input.periodId, session],
    );
    if (!p.rowCount) missing();
    const previous = await client.query(
      'SELECT command=$2::jsonb AS same,result,revision FROM angle_maps WHERE id=$1 AND session_id=$3',
      [input.id, input, session],
    );
    if (previous.rowCount) {
      if (!previous.rows[0].same) throw new RequestProblem('operation_conflict', 409);
      return { id: input.id, revision: previous.rows[0].revision, ...previous.rows[0].result };
    }
    let result;
    try {
      result = alignmentResult(input);
    } catch {
      throw new RequestProblem('invalid_request', 400);
    }
    const durations = await client.query(
      `SELECT s.id,coalesce((metadata.data->>'durationMs')::integer,j.duration_ms) AS duration
      FROM notebook_sources s LEFT JOIN original_metadata metadata ON metadata.source_id=s.id
      LEFT JOIN review_jobs j ON j.source_id=s.id AND j.state='ready' WHERE s.id=ANY($1::uuid[]) AND s.owner_id=$2`,
      [[input.a.id, input.b.id], owner],
    );
    const duration = new Map(durations.rows.map((row) => [row.id, row.duration]));
    if (
      [input.a, input.b].some(
        (track) => !duration.get(track.id) || track.durationUs > duration.get(track.id) * 1000 + 1000,
      )
    ) {
      result.verified = false;
      result.reason = 'unverified-duration';
    }
    const saved = await client.query(
      `INSERT INTO angle_maps VALUES($1,$2,$3,$4,$5,(SELECT coalesce(max(revision),0)+1 FROM angle_maps
      WHERE period_id=$3 AND source_a=$4 AND source_b=$5),$6,$7) RETURNING revision`,
      [input.id, session, input.periodId, input.a.id, input.b.id, input, result],
    );
    return { id: input.id, revision: saved.rows[0].revision, ...result };
  });
}

export async function mapsFor(pool, owner, session) {
  const found = await pool.query(
    `SELECT m.id,m.command,m.result,m.revision FROM angle_maps m
    JOIN notebook_sources a ON a.id=m.source_a AND a.owner_id=$2
    JOIN notebook_sources b ON b.id=m.source_b AND b.owner_id=$2
    WHERE m.session_id=$1 ORDER BY m.revision DESC`,
    [session, owner],
  );
  return found.rows;
}

export async function audioProposal(pool, storage, owner, session, input) {
  if (input?.allowSound !== true) throw new RequestProblem('invalid_request', 400);
  await requireSources(pool, owner, session, [input.a, input.b]);
  const signals = [];
  for (const id of [input.a, input.b]) {
    const media = await privateClip(pool, storage, owner, id);
    // A contribution grants host review only. Analysis requires separate owner permission.
    if (!media.path) missing();
    const { stdout } = await run(
      process.env.BLINDSIDE_FFMPEG || 'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-protocol_whitelist',
        'file',
        '-i',
        media.path,
        '-map',
        '0:a:0?',
        '-t',
        '30',
        '-vn',
        '-ac',
        '1',
        '-ar',
        '8000',
        '-f',
        's16le',
        'pipe:1',
      ],
      { windowsHide: true, encoding: 'buffer', maxBuffer: 512000, timeout: 30000 },
    ).catch(() => ({ stdout: Buffer.alloc(0) }));
    const energy = [];
    for (let i = 0; i + 160 <= stdout.length; i += 160) {
      let sum = 0;
      for (let j = i; j < i + 160; j += 2) sum += Math.abs(stdout.readInt16LE(j));
      energy.push(sum / 80);
    }
    signals.push(energy);
  }
  return { proposal: proposeOffset(...signals) };
}
