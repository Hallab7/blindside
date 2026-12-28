import { lessonDetail } from './lessons.mjs';
import { validId } from './workspace.mjs';
import { transaction } from './transaction.mjs';
import { RequestProblem } from '../src/contracts.mjs';

export async function rehearsalPack(pool, owner, id) {
  const lesson = await lessonDetail(pool, owner, id);
  if (!lesson.author || !lesson.outcome) throw new RequestProblem('unavailable', 404);
  const result = await pool.query(
    `SELECT l.approach,l.reveal FROM lessons l JOIN session_sources s ON s.id=l.source_id AND s.owner_id=$1
    WHERE l.id=$2 AND l.author_id=$1::uuid AND l.team_review_id IS NULL AND l.source_b IS NULL
    AND octet_length(l.approach)+octet_length(l.reveal)<=33554432`,
    [owner, id],
  );
  if (!result.rowCount) throw new RequestProblem('unavailable', 404);
  const { approach, reveal } = result.rows[0];
  return {
    owner,
    id,
    question: lesson.question,
    outcome: lesson.outcome,
    reflection: lesson.reflection,
    expires: Date.now() + 72 * 3600000,
    approach: approach.toString('base64'),
    reveal: reveal.toString('base64'),
  };
}

export async function syncReflection(pool, owner, id, input) {
  if (
    !validId(input?.operationId) ||
    typeof input.original !== 'string' ||
    typeof input.edited !== 'string' ||
    !input.edited.trim() ||
    input.edited.length > 2400 ||
    input.original.length > 2400
  )
    throw new RequestProblem('invalid_request', 400);
  return transaction(pool, async (db) => {
    if (!(await lessonDetail(db, owner, id)).outcome) throw new RequestProblem('unavailable', 404);
    await db.query('SELECT id FROM lesson_attempts WHERE account_id=$1 AND lesson_id=$2 FOR UPDATE', [
      owner,
      id,
    ]);
    const prior = (
      await db.query('SELECT * FROM reflection_receipts WHERE owner_id=$1 AND operation_id=$2', [
        owner,
        input.operationId,
      ])
    ).rows[0];
    if (prior) {
      if (prior.lesson_id !== id || prior.original !== input.original || prior.edited !== input.edited)
        throw new RequestProblem('operation_conflict', 409);
    } else {
      const updated = await db.query(
        'UPDATE lesson_attempts SET reflection=$4 WHERE account_id=$1 AND lesson_id=$2 AND reflection=$3',
        [owner, id, input.original, input.edited],
      );
      if (!updated.rowCount) throw new RequestProblem('operation_conflict', 409);
      await db.query('INSERT INTO reflection_receipts VALUES($1,$2,$3,$4,$5)', [
        owner,
        input.operationId,
        id,
        input.original,
        input.edited,
      ]);
    }
    return { id: input.operationId };
  });
}

export async function checkpoint(pool, owner, id, input) {
  return transaction(pool, async (db) => {
    const lesson = await lessonDetail(db, owner, id);
    const phase = lesson.outcome ? 'reveal' : 'approach';
    await db.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE', [owner]);
    const row = (
      await db.query(
        'SELECT revision,phase,position_ms AS "positionMs",operation_id AS "operationId" FROM lesson_checkpoints WHERE owner_id=$1 AND lesson_id=$2',
        [owner, id],
      )
    ).rows[0];
    if (!input)
      return row?.phase === phase ? row : { revision: row?.revision ?? 0, phase, positionMs: 0 };
    if (
      !validId(input.operationId) ||
      !Number.isSafeInteger(input.positionMs) ||
      input.positionMs < 0 ||
      input.positionMs > 90000 ||
      !Number.isSafeInteger(input.revision) ||
      input.phase !== phase
    )
      throw new RequestProblem('invalid_request', 400);
    if (
      row?.operationId === input.operationId &&
      row.phase === phase &&
      row.positionMs === input.positionMs
    )
      return row;
    if (input.revision !== (row?.revision ?? 0)) throw new RequestProblem('operation_conflict', 409);
    const revision = input.revision + 1;
    await db.query(
      `INSERT INTO lesson_checkpoints VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(owner_id,lesson_id)
      DO UPDATE SET revision=excluded.revision,phase=excluded.phase,position_ms=excluded.position_ms,operation_id=excluded.operation_id`,
      [owner, id, revision, phase, input.positionMs, input.operationId],
    );
    return { revision, phase, positionMs: input.positionMs, operationId: input.operationId };
  });
}
