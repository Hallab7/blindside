import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RequestProblem } from '../src/contracts.mjs';
import { personalSprite } from './preparation.mjs';
import { validId } from './workspace.mjs';
import { lessonDetail } from './lessons.mjs';
import { exportLesson } from './lesson-export.mjs';
import { partSize, beginUpload, putPart, finishUpload, uploadStatus } from './uploads.mjs';
import { probePath } from './media-inspection.mjs';
import { transaction } from './transaction.mjs';
const invalid = () => {
  throw new RequestProblem('invalid_request', 400);
};
const unavailable = () => {
  throw new RequestProblem('unavailable', 503);
};

function gatewayId(gateway) {
  if (typeof gateway !== 'string') return;
  const match = /^(?:http:\/\/sprite\.internal|https:\/\/api\.sprites\.dev)\/v1\/gateway\/(?:[a-zA-Z0-9_-]+\/)?([a-zA-Z0-9_-][a-zA-Z0-9._-]*)$/.exec(gateway);
  return match?.[1];
}

function binding(owner, provider) {
  let entries;
  try {
    entries = JSON.parse(process.env.BLINDSIDE_CONNECTORS || '{}');
  } catch {
    unavailable();
  }
  const value = entries[owner]?.[provider];
  if (!value || !process.env.SPRITES_TOKEN) unavailable();
  const id = gatewayId(value.gateway);
  if (!id) unavailable();
  if (provider === 'box' || provider === 'boxUpload') {
    for (const [principal, other] of Object.entries(entries)) {
      if (
        principal !== owner &&
        ['box', 'boxUpload'].some((key) => gatewayId(other?.[key]?.gateway) === id)
      )
        unavailable();
    }
  }
  return value;
}

export function availablePartners(owner) {
  const available = {};
  for (const name of ['box', 'boxUpload', 'deepgram']) {
    try {
      binding(owner, name);
      available[name] = true;
    } catch {
      available[name] = false;
    }
  }
  return available;
}

// Runs inside the owner's Sprite. Credentials stay at the connector gateway.
async function partnerRequest(config) {
  const body = config.bytes ? Buffer.from(config.bytes, 'base64') : undefined;
  const headers = {};
  if (config.range) headers.Range = config.range;
  if (config.type) headers['Content-Type'] = config.type;
  let payload = body;
  if (config.folder) {
    payload = new FormData();
    payload.set('attributes', JSON.stringify({ name: config.name, parent: { id: config.folder } }));
    payload.set('file', new Blob([body]), config.name);
  }
  const res = await fetch(config.url, {
    method: config.method,
    headers,
    body: payload,
    signal: AbortSignal.timeout(90000),
  });
  if (
    !res.ok ||
    (config.range && (res.status !== 206 || res.headers.get('content-range') !== config.expected))
  )
    throw new Error('Partner request incomplete');
  let length = 0;
  const chunks = [];
  for await (const chunk of res.body) {
    length += chunk.length;
    if (length > config.limit) throw new Error('Oversized response');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('base64');
}

async function remote(owner, settings, config) {
  const sprite = await personalSprite(owner);
  const code =
    "const fs=require('node:fs');(" +
    partnerRequest.toString() +
    ")(JSON.parse(fs.readFileSync(0,'utf8'))).then(s=>process.stdout.write(s)).catch(()=>process.exit(1))";
  const result = await sprite.execFile('node', ['-e', code], {
    input: JSON.stringify({ ...config, url: settings.gateway + config.path }),
    maxBuffer: 2 * config.limit + 2048,
    timeout: 100000,
  });
  if (result.exitCode !== 0) unavailable();
  return Buffer.from(result.stdout, 'base64');
}

async function once(pool, owner, id, provider, key, work) {
  if (!validId(id)) invalid();
  const existing = await transaction(pool, async (db) => {
    await db.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE', [owner]);
    const prior = await db.query(
      'SELECT * FROM partner_jobs WHERE owner_id=$1 AND (id=$2 OR (provider=$3 AND binding=$4)) ORDER BY (id=$2) DESC LIMIT 1',
      [owner, id, provider, key],
    );
    if (prior.rowCount) {
      const row = prior.rows[0];
      if (row.binding !== key || row.provider !== provider)
        throw new RequestProblem('operation_conflict', 409);
      return { state: row.state, result: row.result };
    }
    await db.query(
      "INSERT INTO partner_jobs(owner_id,id,provider,binding,state) VALUES($1,$2,$3,$4,'submitted')",
      [owner, id, provider, key],
    );
    return null;
  });
  if (existing) return existing;
  try {
    const result = await work();
    await pool.query("UPDATE partner_jobs SET state='ready',result=$3 WHERE owner_id=$1 AND id=$2", [
      owner,
      id,
      result,
    ]);
    return { state: 'ready', result };
  } catch {
    await pool.query("UPDATE partner_jobs SET state='unconfirmed' WHERE owner_id=$1 AND id=$2", [
      owner,
      id,
    ]);
    return { state: 'unconfirmed', result: null };
  }
}

export async function boxPart(pool, storage, owner, input) {
  if (
    input?.consent !== true ||
    !/^\d{1,24}$/.test(input.fileId) ||
    !validId(input.sessionId) ||
    !validId(input.operationId)
  )
    invalid();
  const config = binding(owner, 'box');
  if (!config.files?.includes(input.fileId)) throw new RequestProblem('unavailable', 404);
  const path = '/2.0/files/' + input.fileId;
  const file = JSON.parse(
    await remote(owner, config, {
      path: path + '?fields=size,file_version',
      method: 'GET',
      limit: 16384,
    }),
  );
  const version = file.file_version?.id;
  if (!/^\d{1,24}$/.test(version) || !Number.isSafeInteger(file.size)) unavailable();
  const upload = await beginUpload(pool, owner, {
    ...input,
    name: 'Box ' + input.fileId + ' version ' + version,
    bytes: file.size,
    privateReview: true,
  });
  const current = await uploadStatus(pool, owner, upload.id);
  if (current.sourceId) return { sourceId: current.sourceId };
  const seen = new Set(current.parts.map((p) => p.ordinal));
  const count = Math.ceil(file.size / partSize);
  let index = 0;
  while (seen.has(index)) index++;
  if (index === count) return finishUpload(pool, storage, owner, upload.id);
  const start = index * partSize,
    end = Math.min(file.size, start + partSize) - 1;
  const bytes = await remote(owner, config, {
    path: path + '/content?version=' + version,
    method: 'GET',
    range: 'bytes=' + start + '-' + end,
    expected: 'bytes ' + start + '-' + end + '/' + file.size,
    limit: end - start + 1,
  });
  await putPart(
    pool,
    storage,
    owner,
    upload.id,
    index,
    createHash('sha256').update(bytes).digest('hex'),
    bytes,
  );
  return { parts: seen.size + 1, count, version };
}

export async function boxWrite(pool, owner, input) {
  if (!validId(input?.lessonId) || input.consent !== true) invalid();
  const config = binding(owner, 'boxUpload');
  if (!/^\d{1,24}$/.test(config.folder)) unavailable();
  const archive = await exportLesson(pool, owner, input.lessonId);
  if (archive.size > 45 * 1024 ** 2) throw new RequestProblem('quota_exceeded', 413);
  return once(pool, owner, input.operationId, 'box', input.lessonId + ':' + config.folder, async () => {
    const files = JSON.parse(
      await remote(owner, config, {
        path: '/api/2.0/files/content',
        method: 'POST',
        folder: config.folder,
        name: 'blindside-' + input.lessonId + '.zip',
        bytes: archive.bytes.toString('base64'),
        limit: 65536,
      }),
    );
    const file = files.entries?.[0];
    if (!file?.id || file.sha1 !== createHash('sha1').update(archive.bytes).digest('hex')) unavailable();
    return { fileId: file.id, version: file.file_version?.id };
  });
}

export async function transcribe(
  pool,
  owner,
  { lessonId, operationId, language, type, consent },
  audio,
) {
  if (
    consent !== 'yes' ||
    !validId(lessonId) ||
    !validId(operationId) ||
    !['en', 'es', 'fr', 'de', 'pt', 'it'].includes(language) ||
    !['audio/webm', 'audio/mp4', 'audio/wav', 'audio/mpeg', 'audio/ogg'].includes(type)
  )
    invalid();
  if (!(await lessonDetail(pool, owner, lessonId)).outcome) throw new RequestProblem('unavailable', 404);
  const config = binding(owner, 'deepgram');
  const dir = await mkdtemp(join(tmpdir(), 'blindside-voice-')),
    path = join(dir, 'note');
  try {
    await writeFile(path, audio);
    const { stdout } = await promisify(execFile)(
      probePath,
      [
        '-v',
        'error',
        '-protocol_whitelist',
        'file',
        '-format_whitelist',
        'mov,matroska,webm,wav,mp3,ogg',
        '-show_entries',
        'stream=codec_type:format=duration',
        '-of',
        'json',
        path,
      ],
      { timeout: 10000, windowsHide: true },
    );
    const media = JSON.parse(stdout),
      seconds = Number(media.format.duration);
    if (
      !(seconds > 0 && seconds <= 90.1) ||
      media.streams.length !== 1 ||
      media.streams[0].codec_type !== 'audio'
    )
      invalid();
  } catch {
    invalid();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  const key = [lessonId, language, createHash('sha256').update(audio).digest('hex')].join(':');
  return once(pool, owner, operationId, 'deepgram', key, async () => {
    const reply = JSON.parse(
      await remote(owner, config, {
        path: '/v1/listen?language=' + language + '&punctuate=true',
        method: 'POST',
        type,
        bytes: audio.toString('base64'),
        limit: 1024 * 1024,
      }),
    );
    if (!(await lessonDetail(pool, owner, lessonId)).outcome) throw new Error();
    const transcript = reply.results?.channels?.[0]?.alternatives?.[0]?.transcript;
    if (typeof transcript !== 'string') throw new Error();
    return { transcript: transcript.slice(0, 2400), receipt: reply.metadata?.request_id };
  });
}
