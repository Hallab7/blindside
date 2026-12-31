import { AsyncLocalStorage } from 'node:async_hooks';
import { createWriteStream } from 'node:fs';
import { mkdtemp, open, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { RequestProblem } from '../src/contracts.mjs';

const blockSize = 4 * 1024 * 1024;
const scratch = new AsyncLocalStorage();

// Hosted requests and jobs share only committed PostgreSQL objects. Temporary
// decoder inputs belong to one operation and can disappear with the container.
export async function withMediaScratch(work) {
  const dir = await mkdtemp(join(tmpdir(), 'blindside-'));
  try {
    return await scratch.run(dir, work);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export function scratchPath() {
  const dir = scratch.getStore();
  if (!dir) throw new Error('A hosted media operation requires a scratch directory.');
  return join(dir, randomUUID());
}

export async function storeMedia(db, owner, key, review, source) {
  const size = Buffer.isBuffer(source) ? source.length : (await stat(source)).size;
  const result = await db.query(
    'INSERT INTO media_objects(owner_id,object_key,review_id,byte_count) VALUES($1,$2,$3,$4) ON CONFLICT(object_key) DO NOTHING RETURNING id',
    [owner, key, review, size],
  );
  if (!result.rowCount) return;
  const file = Buffer.isBuffer(source) ? null : await open(source, 'r');
  try {
    for (let offset = 0, ordinal = 0; offset < size; offset += blockSize, ordinal++) {
      const length = Math.min(blockSize, size - offset);
      const block = file ? Buffer.allocUnsafe(length) : source.subarray(offset, offset + length);
      if (file) {
        let read = 0;
        while (read < length) {
          const { bytesRead } = await file.read(block, read, length - read, offset + read);
          if (!bytesRead) throw new Error('Incomplete media file.');
          read += bytesRead;
        }
      }
      await db.query('INSERT INTO media_blocks VALUES($1,$2,$3)', [result.rows[0].id, ordinal, block]);
    }
  } finally {
    await file?.close();
  }
}

export async function hostedAsset(db, owner, key, type, asFile) {
  const { rows } = await db.query('SELECT id,byte_count FROM media_objects WHERE owner_id=$1 AND object_key=$2', [owner, key]);
  if (!rows.length) throw new RequestProblem('unavailable', 404);
  const { id, byte_count } = rows[0];
  const size = Number(byte_count);
  async function* blocks(start, end) {
    for (let ordinal = Math.floor(start / blockSize); ordinal <= Math.floor(end / blockSize); ordinal++) {
      const block = (await db.query('SELECT payload FROM media_blocks WHERE object_id=$1 AND ordinal=$2', [id, ordinal])).rows[0];
      if (!block) throw new Error('Media block unavailable.');
      yield block.payload.subarray(Math.max(0, start - ordinal * blockSize), end - ordinal * blockSize + 1);
    }
  }
  if (!asFile) return { type, size, stream: (start, end) => Readable.from(blocks(start, end)) };
  const path = scratchPath();
  await pipeline(Readable.from(blocks(0, size - 1)), createWriteStream(path, {flags:'wx', mode:0o600}));
  return { type, size, path };
}
