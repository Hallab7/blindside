import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { mkdir, rename, unlink, writeFile, stat } from 'node:fs/promises';
import { hostedAsset, storeMedia } from './hosted-media.mjs';
import { validateSessionCommand, RequestProblem } from '../src/contracts.mjs';

export const validId = (value) =>
  typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export async function listSessions(pool, owner) {
  const result = await pool.query(
    `SELECT s.id,s.revision::int,CASE WHEN s.draft ? 'playbackNotes' THEN jsonb_set(s.draft,'{playbackNotes}',
      coalesce((SELECT jsonb_agg(n.note ORDER BY n.ord) FROM jsonb_array_elements(s.draft->'playbackNotes') WITH ORDINALITY n(note,ord)
        JOIN notebook_sources src ON src.id::text=n.note->>'sourceId' AND src.session_id=s.id),'[]'::jsonb)) ELSE s.draft END AS draft
      FROM sessions s WHERE s.owner_id=$1 ORDER BY s.id`,
    [owner],
  );
  return result.rows;
}
export async function getSession(pool, owner, id) {
  if (!validId(id)) throw new RequestProblem('unavailable', 404);
  const result = await pool.query('SELECT id,revision::int,draft FROM sessions WHERE id=$1 AND owner_id=$2', [
    id,
    owner,
  ]);
  if (!result.rowCount) throw new RequestProblem('unavailable', 404);
  const sources = await pool.query(
    'SELECT id,origin,content_type AS "contentType",byte_count::float8 AS "byteCount" FROM notebook_sources WHERE owner_id=$1 AND session_id=$2 ORDER BY created_at,id',
    [owner, id],
  );
  const record=result.rows[0];
  if (record.draft.playbackNotes) {
    const permitted=new Set(sources.rows.map(source=>source.id));
    record.draft.playbackNotes=record.draft.playbackNotes.filter(note=>permitted.has(note.sourceId));
  }
  return { ...record, sources: sources.rows };
}
export async function editSession(pool, owner, id, command) {
  if (!validId(id) || !Number.isSafeInteger(command?.baseRevision) || command.baseRevision < 1)
    throw new RequestProblem('invalid_request', 400);
  validateSessionCommand({ ...command, baseRevision: 0 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const head = await client.query('SELECT last_cursor FROM change_heads WHERE owner_id=$1 FOR UPDATE', [
      owner,
    ]);
    if (!head.rowCount) throw new RequestProblem('unavailable', 404);
    const previous = await client.query(
      'SELECT session_id, receipt, command=$3::jsonb AS matches FROM session_edit_receipts WHERE owner_id=$1 AND operation_id=$2',
      [owner, command.operationId, command],
    );
    if (previous.rowCount) {
      const prior = previous.rows[0];
      if (prior.session_id !== id || !prior.matches) throw new RequestProblem('operation_conflict', 409);
      await client.query('COMMIT');
      return prior.receipt;
    }
    const session = await client.query(
      'SELECT revision FROM sessions WHERE id=$1 AND owner_id=$2 FOR UPDATE',
      [id, owner],
    );
    if (!session.rowCount) throw new RequestProblem('unavailable', 404);
    if (Number(session.rows[0].revision) !== command.baseRevision)
      throw new RequestProblem('operation_conflict', 409);
    const notes = command.draft.playbackNotes ?? [];
    if (notes.length) {
      const allowed = await client.query(
        'SELECT id FROM notebook_sources WHERE session_id=$1 AND owner_id=$2',
        [id, owner],
      );
      const permitted = new Set(allowed.rows.map((row) => row.id));
      if (notes.some((note) => !permitted.has(note.sourceId)))
        throw new RequestProblem('invalid_request', 400);
    }
    const nextRevision = command.baseRevision + 1;
    const cursor = (
      await client.query(
        'UPDATE change_heads SET last_cursor=last_cursor+1 WHERE owner_id=$1 RETURNING last_cursor',
        [owner],
      )
    ).rows[0].last_cursor;
    await client.query('UPDATE sessions SET draft=$2,revision=$3 WHERE id=$1', [
      id,
      command.draft,
      nextRevision,
    ]);
    await client.query('INSERT INTO session_changes VALUES($1,$2,$3,$4)', [owner, cursor, id, nextRevision]);
    const receipt = {
      schemaVersion: 1,
      sessionId: id,
      operationId: command.operationId,
      revision: nextRevision,
      changeCursor: cursor,
    };
    await client.query('INSERT INTO session_edit_receipts VALUES($1,$2,$3,$4,$5)', [
      owner,
      command.operationId,
      id,
      command,
      receipt,
    ]);
    await client.query('COMMIT');
    return receipt;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function attachClip(pool, storage, owner, id, operationId, type, bytes) {
  if (!validId(operationId)) throw new RequestProblem('invalid_request', 400);
  if (
    !(type === 'video/mp4' && bytes.toString('ascii', 4, 8) === 'ftyp') &&
    !(type === 'video/webm' && bytes.subarray(0, 4).equals(Buffer.from('1a45dfa3', 'hex')))
  )
    throw new RequestProblem('invalid_request', 415);
  await getSession(pool, owner, id);
  const digest = createHash('sha256').update(bytes).digest('hex');
  const directory = join(storage, 'originals', owner);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const path = join(directory, digest);
  const temp = join(directory, randomUUID() + '.partial');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT last_cursor FROM change_heads WHERE owner_id=$1 FOR UPDATE', [owner]);
    const existing = await client.query(
      'SELECT id, session_id, digest, content_type FROM session_sources WHERE owner_id=$1 AND operation_id=$2',
      [owner, operationId],
    );
    if (existing.rowCount) {
      const row = existing.rows[0];
      if (row.digest !== digest || row.session_id !== id || row.content_type !== type)
        throw new RequestProblem('operation_conflict', 409);
    }
    // A byte-identical retry also repairs a missing or interrupted local object.
    if (pool.hostedMedia) {
      await storeMedia(client, owner, 'original/' + owner + '/' + digest, null, bytes);
    } else {
      await writeFile(temp, bytes, { flag: 'wx', mode: 0o600, flush: true });
      await rename(temp, path);
    }
    if (existing.rowCount) {
      await client.query('COMMIT');
      return { id: existing.rows[0].id, byteCount: bytes.length };
    }
    const sourceId = randomUUID();
    await client.query(
      'INSERT INTO session_sources(id,session_id,owner_id,operation_id,digest,content_type,byte_count) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [sourceId, id, owner, operationId, digest, type, bytes.length],
    );
    await client.query('COMMIT');
    return { id: sourceId, byteCount: bytes.length };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await unlink(temp).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}
export async function privateClip(pool, storage, owner, id, asFile = true) {
  if (!validId(id)) throw new RequestProblem('unavailable', 404);
  const result = await pool.query(
    'SELECT digest,content_type,byte_count FROM session_sources s WHERE id=$1 AND owner_id=$2 AND EXISTS(SELECT 1 FROM notebook_sources n WHERE n.id=s.id)',
    [id, owner],
  );
  if (!result.rowCount) {
    const camera=await pool.query(`SELECT private_movie AS bytes FROM camera_contributions
      WHERE id=$1 AND host_id=$2 AND state='accepted' AND expires_at>now() AND EXISTS(SELECT 1 FROM notebook_sources n WHERE n.id=$1)`,[id,owner]);
    if (!camera.rowCount) throw new RequestProblem('unavailable',404);
    const bytes=camera.rows[0].bytes;
    return {bytes,type:'video/mp4',size:bytes.length};
  }
  const row = result.rows[0];
  if (pool.hostedMedia) return hostedAsset(pool, owner, 'original/' + owner + '/' + row.digest, row.content_type, asFile);
  const path = join(storage, 'originals', owner, row.digest);
  if ((await stat(path)).size !== Number(row.byte_count)) throw new RequestProblem('unavailable', 503);
  return { path, type: row.content_type, size: Number(row.byte_count) };
}
