import { validId } from './workspace.mjs';
import { transaction } from './transaction.mjs';
import { RequestProblem } from '../src/contracts.mjs';

function invalid() {
  throw new RequestProblem('invalid_request', 400);
}
function missing() {
  throw new RequestProblem('unavailable', 404);
}
function conflict() {
  throw new RequestProblem('operation_conflict', 409);
}
const text = (value, limit) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
const offset = (v) => Number.isSafeInteger(v) && v >= 0 && v <= 180 * 60 * 1000;

export async function matchTimeline(pool, owner, id) {
  if (!validId(id)) missing();
  if (!(await pool.query('SELECT 1 FROM sessions WHERE owner_id=$1 AND id=$2', [owner, id])).rowCount)
    missing();
  const periods = (
    await pool.query(
      'SELECT id,name,direction,sequence FROM match_periods WHERE session_id=$1 ORDER BY sequence',
      [id],
    )
  ).rows;
  const marks = (
    await pool.query(
      `SELECT m.id,m.period_id AS "periodId",m.offset_ms AS "offsetMs",m.label,m.pressure,m.role
    FROM sideline_marks m JOIN match_periods p ON p.id=m.period_id WHERE p.session_id=$1 AND NOT m.withdrawn ORDER BY p.sequence,m.offset_ms,m.id`,
      [id],
    )
  ).rows;
  const metadata = (
    await pool.query(
      `SELECT s.id,u.name,m.data FROM session_sources s JOIN original_metadata m ON m.source_id=s.id
    JOIN original_uploads u ON u.source_id=s.id WHERE s.session_id=$1 AND s.owner_id=$2 ORDER BY s.created_at`,
      [id, owner],
    )
  ).rows;
  return { periods, marks, metadata };
}

export async function changeTimeline(pool, owner, sessionId, input) {
  if (!validId(sessionId) || !validId(input?.id)) invalid();
  return transaction(pool, async (client) => {
    const session = await client.query(
      'SELECT id FROM sessions WHERE owner_id=$1 AND id=$2 FOR UPDATE',
      [owner, sessionId],
    );
    if (!session.rowCount) missing();
    const { id, action } = input;
    if (action === 'period') {
      if (!text(input.name, 80) || !['left', 'right'].includes(input.direction)) invalid();
      const result = await client.query(
        `INSERT INTO match_periods VALUES($1,$2,$3,$4,(SELECT coalesce(max(sequence),0)+1 FROM match_periods WHERE session_id=$2))
        ON CONFLICT(id) DO UPDATE SET id=excluded.id WHERE match_periods.session_id=excluded.session_id AND match_periods.name=excluded.name
        AND match_periods.direction=excluded.direction RETURNING id`,
        [id, sessionId, input.name.trim(), input.direction],
      );
      if (!result.rowCount) conflict();
    } else if (action === 'mark') {
      if (
        !validId(input.periodId) ||
        !offset(input.offsetMs) ||
        !text(input.label, 160) ||
        typeof input.role !== 'string' ||
        input.role.length > 80 ||
        typeof input.pressure !== 'string' ||
        input.pressure.length > 80
      )
        invalid();
      const result = await client.query(
        `INSERT INTO sideline_marks(id,period_id,offset_ms,label,role,pressure)
        SELECT $1,id,$3,$4,$5,$6 FROM match_periods WHERE id=$2 AND session_id=$7
        ON CONFLICT(id) DO UPDATE SET id=excluded.id WHERE sideline_marks.period_id=excluded.period_id AND sideline_marks.offset_ms=excluded.offset_ms
        AND sideline_marks.label=excluded.label AND sideline_marks.role=excluded.role AND sideline_marks.pressure=excluded.pressure RETURNING id`,
        [id, input.periodId, input.offsetMs, input.label.trim(), input.role, input.pressure, sessionId],
      );
      if (!result.rowCount) conflict();
    } else {
      if (!['undo', 'correct'].includes(action) || (action === 'correct' && !offset(input.offsetMs)))
        invalid();
      const updated = await client.query(
        `UPDATE sideline_marks m SET withdrawn=$3,offset_ms=coalesce($4,offset_ms)
        FROM match_periods p WHERE m.id=$1 AND p.id=m.period_id AND p.session_id=$2 AND (NOT m.withdrawn OR $3) RETURNING m.id`,
        [id, sessionId, action === 'undo', action === 'correct' ? input.offsetMs : null],
      );
      if (!updated.rowCount) missing();
    }
    return { id };
  });
}
