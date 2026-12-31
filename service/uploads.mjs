import { randomUUID, createHash } from 'node:crypto';
import { join } from 'node:path';
import { storeMedia } from './hosted-media.mjs';
import { createReadStream } from 'node:fs';
import { mkdir, open, rm, rename, writeFile } from 'node:fs/promises';
import { validId } from './workspace.mjs';
import { transaction } from './transaction.mjs';
import { inspectMovie } from './media-inspection.mjs';
import { RequestProblem } from '../src/contracts.mjs';

export const partSize = 4 * 1024 * 1024;
const maximum = 20 * 1024 ** 3;
const invalid = () => {
  throw new RequestProblem('invalid_request', 400);
};
const missing = () => {
  throw new RequestProblem('unavailable', 404);
};
const conflict = () => {
  throw new RequestProblem('operation_conflict', 409);
};

export async function beginUpload(pool, owner, input) {
  if (
    !input ||
    !validId(input.sessionId) ||
    !validId(input.operationId) ||
    input.privateReview !== true ||
    typeof input.name !== 'string' ||
    !input.name.trim() ||
    input.name.length > 240 ||
    !Number.isSafeInteger(input.bytes) ||
    input.bytes < 1 ||
    input.bytes > maximum
  )
    invalid();
  return transaction(pool, async (client) => {
    await client.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE', [owner]);
    const session = await client.query('SELECT id FROM sessions WHERE id=$1 AND owner_id=$2', [
      input.sessionId,
      owner,
    ]);
    if (!session.rowCount) missing();
    const old = await client.query(
      'SELECT id,name,total_bytes,session_id FROM original_uploads WHERE owner_id=$1 AND operation_id=$2',
      [owner, input.operationId],
    );
    if (old.rowCount) {
      const row = old.rows[0];
      if (
        row.name !== input.name ||
        Number(row.total_bytes) !== input.bytes ||
        row.session_id !== input.sessionId
      )
        conflict();
      return { id: row.id, partSize };
    }
    const quota = await client.query(
      'SELECT coalesce(sum(total_bytes),0) AS reserved FROM original_uploads WHERE owner_id=$1',
      [owner],
    );
    if (Number(quota.rows[0].reserved) + input.bytes > 40 * 1024 ** 3)
      throw new RequestProblem('quota_exceeded', 413);
    const id = randomUUID();
    await client.query(
      'INSERT INTO original_uploads(id,owner_id,session_id,operation_id,name,total_bytes) VALUES($1,$2,$3,$4,$5,$6)',
      [id, owner, input.sessionId, input.operationId, input.name, input.bytes],
    );
    return { id, partSize };
  });
}

async function getUpload(client, owner, id, lock = false) {
  if (!validId(id)) missing();
  const result = await client.query(
    `SELECT * FROM original_uploads WHERE owner_id=$1 AND id=$2 AND
    (source_id IS NOT NULL OR updated_at>now()-interval '48 hours') ${lock ? 'FOR UPDATE' : ''}`,
    [owner, id],
  );
  if (!result.rowCount) missing();
  return result.rows[0];
}
export async function uploadStatus(pool, owner, id) {
  const row = await getUpload(pool, owner, id);
  const parts = await pool.query(
    'SELECT ordinal,digest FROM original_parts WHERE upload_id=$1 ORDER BY ordinal',
    [id],
  );
  return {
    id,
    name: row.name,
    bytes: Number(row.total_bytes),
    partSize,
    sourceId: row.source_id,
    parts: parts.rows,
  };
}

export async function putPart(pool, storage, owner, id, index, hash, bytes) {
  if (
    !Number.isSafeInteger(index) ||
    index < 0 ||
    !/^[0-9a-f]{64}$/.test(hash) ||
    createHash('sha256').update(bytes).digest('hex') !== hash
  )
    invalid();
  return transaction(pool, async (client) => {
    const row = await getUpload(client, owner, id, true);
    if (row.source_id) conflict();
    if (bytes.length !== Math.min(partSize, Number(row.total_bytes) - index * partSize) || !bytes.length)
      invalid();
    const old = await client.query(
      'SELECT digest FROM original_parts WHERE upload_id=$1 AND ordinal=$2',
      [id, index],
    );
    if (old.rowCount && old.rows[0].digest !== hash) conflict();
    if (pool.hostedMedia) {
      await client.query('INSERT INTO original_parts(upload_id,ordinal,digest,bytes,payload) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
        [id, index, hash, bytes.length, bytes]);
    } else {
      const folder = join(storage, 'transfers', id);
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const temp = join(folder, randomUUID() + '.partial');
      try {
        await writeFile(temp, bytes, { flag: 'wx', mode: 0o600, flush: true });
        await rename(temp, join(folder, String(index)));
      } finally {
        await rm(temp, { force: true });
      }
      await client.query('INSERT INTO original_parts(upload_id,ordinal,digest,bytes) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', [
        id,
        index,
        hash,
        bytes.length,
      ]);
    }
    await client.query('UPDATE original_uploads SET updated_at=now() WHERE id=$1', [id]);
    return { ordinal: index, digest: hash };
  });
}

export async function finishUpload(pool, storage, owner, id) {
  const folder = join(storage, 'transfers', validId(id) ? id : 'invalid');
  const result = await transaction(pool, async (client) => {
    const row = await getUpload(client, owner, id, true);
    if (row.source_id) return { sourceId: row.source_id };
    const parts = (
      await client.query(
        'SELECT ordinal,digest FROM original_parts WHERE upload_id=$1 ORDER BY ordinal',
        [id],
      )
    ).rows;
    if (parts.length !== Math.ceil(Number(row.total_bytes) / partSize)) conflict();
    const dest = join(storage, 'originals', owner);
    await mkdir(dest, { recursive: true, mode: 0o700 });
    const tmp = join(dest, randomUUID() + '.partial');
    const hash = createHash('sha256');
    try {
      const handle = await open(tmp, 'wx', 0o600);
      try {
        for (const part of parts) {
          const verify = createHash('sha256');
          const chunks = pool.hostedMedia
            ? [(await client.query('SELECT payload FROM original_parts WHERE upload_id=$1 AND ordinal=$2', [id, part.ordinal])).rows[0].payload]
            : createReadStream(join(folder, String(part.ordinal)));
          for await (const chunk of chunks) {
            await handle.writeFile(chunk);
            hash.update(chunk);
            verify.update(chunk);
          }
          if (verify.digest('hex') !== part.digest) conflict();
        }
        await handle.sync();
      } finally {
        await handle.close();
      }
      const metadata = await inspectMovie(tmp);
      const digest = hash.digest('hex');
      const sourceId = randomUUID();
      if (pool.hostedMedia) {
        await storeMedia(client, owner, 'original/' + owner + '/' + digest, null, tmp);
        await client.query('UPDATE original_parts SET payload=NULL WHERE upload_id=$1', [id]);
      } else {
        await rename(tmp, join(dest, digest));
      }
      await client.query(
        `INSERT INTO session_sources(id,session_id,owner_id,operation_id,digest,content_type,byte_count)
        VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [sourceId, row.session_id, owner, id, digest, metadata.type, row.total_bytes],
      );
      await client.query('INSERT INTO original_metadata VALUES($1,$2)', [sourceId, metadata]);
      await client.query('UPDATE original_uploads SET source_id=$2 WHERE id=$1', [id, sourceId]);
      return { sourceId };
    } finally {
      await rm(tmp, { force: true });
    }
  });
  await rm(folder, { recursive: true, force: true });
  return result;
}

export async function expireUploads(pool, storage) {
  const stale = await pool.query(
    "SELECT id FROM original_uploads WHERE source_id IS NULL AND updated_at<=now()-interval '48 hours'",
  );
  for (const { id } of stale.rows) {
    await transaction(pool, async (client) => {
      const removed = await client.query(
        "DELETE FROM original_uploads WHERE id=$1 AND source_id IS NULL AND updated_at<=now()-interval '48 hours' RETURNING id",
        [id],
      );
      if (removed.rowCount) await rm(join(storage, 'transfers', id), { recursive: true, force: true });
    });
  }
}
