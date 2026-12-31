import { randomUUID } from 'node:crypto';
import { RequestProblem } from '../src/contracts.mjs';
import { transaction } from './transaction.mjs';
import { recordMarker } from './removal.mjs';
export async function fileReport(pool, input, storage) {
  if (
    !['withdrawal', 'accessibility', 'support', 'abuse', 'account removal'].includes(input?.kind) ||
    typeof input.reference !== 'string' ||
    input.reference.length > 200 ||
    typeof input.description !== 'string' ||
    !input.description.trim() ||
    input.description.length > 1600 ||
    typeof input.email !== 'string' ||
    input.email.length > 254 ||
    (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))
  )
    throw new RequestProblem('invalid_request', 400);
  return transaction(pool, async (db) => {
    const id = randomUUID();
    await db.query(
      'INSERT INTO support_cases(id,kind,reference,description,reply_to) VALUES($1,$2,$3,$4,$5)',
      [id, input.kind, input.reference.trim(), input.description.trim(), input.email.trim()],
    );
    if (
      ['withdrawal', 'abuse'].includes(input.kind) &&
      /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input.reference.trim())
    ) {
      const sources = await db.query(
        `INSERT INTO reported_sources(source_id,case_id) SELECT src,$2 FROM (
        SELECT id AS src FROM notebook_sources WHERE id=$1 UNION SELECT source_id FROM team_reviews WHERE id=$1
        UNION SELECT source_id FROM lessons WHERE id=$1 UNION SELECT id FROM camera_contributions WHERE id=$1) x ON CONFLICT DO NOTHING RETURNING source_id`,
        [input.reference.trim(), id],
      );
      if (sources.rowCount)
        await recordMarker(storage, {
          id,
          category: 'hold',
          sources: sources.rows.map((r) => r.source_id),
        }, pool.hostedMedia ? db : null);
    }
    return { receipt: id };
  });
}
