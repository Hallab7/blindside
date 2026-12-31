import { transaction } from './transaction.mjs';
import { validId } from './workspace.mjs';
import { readBody } from './http.mjs';
import { RequestProblem } from '../src/contracts.mjs';

const partSize = 4 * 1024 * 1024;
const invalid = () => { throw new RequestProblem('invalid_request', 400); };

// Most browser uploads use the resumable original importer. Camera grants and
// voice notes have separate recipients and use short-lived, owner-scoped parts.
export async function stageAttachment(pool, owner, req, batch, ordinal) {
  const target = req.headers['x-attachment-target'];
  const total = Number(req.headers['x-attachment-bytes']);
  const camera = /^\/v1\/contributions\/([\da-f-]+)\/movie$/.exec(target);
  const voice = target === '/v1/partners/voice';
  if (!validId(batch) || !(voice || (camera && validId(camera[1]))) ||
      !Number.isSafeInteger(total) || total <= partSize || total > (voice ? 8 : 32) * 1024 ** 2 ||
      !Number.isInteger(ordinal) || ordinal < 0 || ordinal >= Math.ceil(total / partSize)) invalid();
  const chunk = await readBody(req, partSize, 'quota_exceeded');
  if (chunk.length !== Math.min(partSize, total - ordinal * partSize)) invalid();
  return transaction(pool, async db => {
    await db.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE', [owner]);
    if (camera && !(await db.query("SELECT 1 FROM camera_contributions WHERE id=$1 AND contributor_id=$2 AND state IN ('ready','pending','accepted') AND expires_at>now()", [camera[1], owner])).rowCount)
      throw new RequestProblem('unavailable', 404);
    await db.query('DELETE FROM attachment_parts WHERE owner_id=$1 AND expires_at<=now()', [owner]);
    const used = await db.query('SELECT coalesce(sum(octet_length(payload)),0) AS bytes FROM attachment_parts WHERE owner_id=$1', [owner]);
    if (Number(used.rows[0].bytes) + chunk.length > 96 * 1024 ** 2) throw new RequestProblem('quota_exceeded', 413);
    const result = await db.query(`INSERT INTO attachment_parts(owner_id,target,batch,ordinal,total,payload) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT(owner_id,target,batch,ordinal) DO UPDATE SET expires_at=excluded.expires_at
      WHERE attachment_parts.total=excluded.total AND attachment_parts.payload=excluded.payload RETURNING ordinal`,
      [owner, target, batch, ordinal, total, chunk]);
    if (!result.rowCount) throw new RequestProblem('operation_conflict', 409);
    return { ordinal };
  });
}
export async function attachmentBody(pool, owner, req, path, max) {
  const batch = req.headers['x-attachment-batch'];
  if (!batch) return readBody(req, max, 'quota_exceeded');
  if (!validId(batch)) invalid();
  const {rows} = await pool.query(`SELECT ordinal,total,payload FROM attachment_parts WHERE owner_id=$1 AND target=$2 AND batch=$3 AND expires_at>now() ORDER BY ordinal`, [owner, path, batch]);
  const total = rows[0]?.total;
  if (!total || total > max || rows.length !== Math.ceil(total / partSize) ||
      rows.some((r,i) => r.ordinal !== i || r.total !== total || r.payload.length !== Math.min(total - i * partSize, partSize)))
    throw new RequestProblem('operation_conflict', 409);
  return Buffer.concat(rows.map(row => row.payload), total);
}
export async function finishAttachment(pool, owner, req, path, result) {
  const batch = req.headers['x-attachment-batch'];
  if (batch) await pool.query('DELETE FROM attachment_parts WHERE owner_id=$1 AND target=$2 AND batch=$3', [owner,path,batch]);
  return result;
}
