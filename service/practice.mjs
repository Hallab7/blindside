import { RequestProblem } from '../src/contracts.mjs';
import { validId } from './workspace.mjs';
import { lessonDetail } from './lessons.mjs';
const missing = () => {
  throw new RequestProblem('unavailable', 404);
};
const invalid = () => {
  throw new RequestProblem('invalid_request', 400);
};
const conflict = () => {
  throw new RequestProblem('operation_conflict', 409);
};
const text = (value, n) => typeof value === 'string' && value.trim() && value.length <= n;
export const exercises = {
  midfield:
    'Have a partner signal a side before feeding the ball. Call the side and pass through that gate. Switch after five.',
  wide: 'Alternate an early near run and a delayed far run. Choose whether to drive or cut back on each feed.',
  defender:
    'Walk through three starting positions in a two against one. Say when to delay and when to protect the lane.',
  keeper:
    'Ask a partner to change the available target before each roll. Name the signal before releasing the ball.',
  solo: 'Mark three lanes. Scan and call an available lane before watching the next touch.',
};

export async function respondAssignment(pool, actor, id, input) {
  const lesson = await lessonDetail(pool, actor, id);
  if (
    lesson.author ||
    !['accepted', 'declined'].includes(input?.status) ||
    typeof input.share !== 'boolean'
  )
    invalid();
  await pool.query(
    `INSERT INTO lesson_responses(lesson_id,account_id,status,share) VALUES($1,$2,$3,$4)
    ON CONFLICT(lesson_id,account_id) DO UPDATE SET status=excluded.status,share=excluded.share`,
    [id, actor, input.status, input.status === 'accepted' && input.share],
  );
  return { status: input.status };
}
export async function assignmentStatus(pool, actor, id) {
  const lesson = await lessonDetail(pool, actor, id);
  if (!lesson.author)
    return (
      await pool.query(
        'SELECT status,share,muted FROM lesson_responses WHERE lesson_id=$1 AND account_id=$2',
        [id, actor],
      )
    ).rows;
  return (
    await pool.query(
      `SELECT p.id,p.email,coalesce(r.status,'unopened') AS status,
    CASE WHEN r.share AND r.status='accepted' THEN a.command END AS response,
    CASE WHEN r.share AND r.status='accepted' THEN a.reflection END AS reflection
    FROM lessons l JOIN lesson_audience s ON s.lesson_id=l.id JOIN accounts p ON p.id=s.account_id
    LEFT JOIN lesson_responses r ON r.lesson_id=l.id AND r.account_id=p.id
    LEFT JOIN lesson_attempts a ON a.lesson_id=l.id AND a.account_id=p.id
    WHERE l.id=$1 AND l.author_id=$2 ORDER BY p.email`,
      [id, actor],
    )
  ).rows;
}

export async function assignmentSummary(pool, actor, id) {
  const current = await lessonDetail(pool, actor, id);
  if (!current.author) missing();
  const { rows } = await pool.query(
    `WITH recipients AS (
    SELECT h.*,g.account_id IS NOT NULL AS active,r.status,
      CASE WHEN g.account_id IS NOT NULL AND r.status='accepted' AND r.share THEN a.command->>'choice' END AS choice,
      a.rehearsal, l.command AS rubric
    FROM assigned_history h JOIN lessons l ON l.id=h.lesson_id
    LEFT JOIN lesson_audience g ON g.lesson_id=h.lesson_id AND g.account_id=h.player_id
    LEFT JOIN lesson_responses r ON r.lesson_id=h.lesson_id AND r.account_id=h.player_id
    LEFT JOIN lesson_attempts a ON a.lesson_id=h.lesson_id AND a.account_id=h.player_id
    WHERE h.lesson_id=$1 AND l.author_id=$2
  ), results AS (
    SELECT *, choice NOT IN ('Skip','Unsure') AND NOT rehearsal AND
      (rubric->>'criterion' IS NOT NULL OR jsonb_array_length(rubric->'criteria')>0) AS scored FROM recipients
  )
  SELECT count(*)::int AS assigned,count(*) FILTER(WHERE NOT active)::int AS withdrawn,
    count(*) FILTER(WHERE active AND status='accepted')::int AS accepted,
    count(*) FILTER(WHERE active AND status='declined')::int AS declined,
    count(*) FILTER(WHERE active AND NOT opened)::int AS unopened,
    count(choice)::int AS shared,count(*) FILTER(WHERE choice='Skip')::int AS skipped,
    count(*) FILTER(WHERE choice='Unsure')::int AS unsure,count(*) FILTER(WHERE scored)::int AS scored,
    count(*) FILTER(WHERE scored AND (choice=rubric->>'criterion' OR rubric->'criteria' ? choice))::int AS matching
    FROM results`,
    [id, actor],
  );
  return rows[0];
}

export async function feedback(pool, actor, id, player, input) {
  if (!validId(player)) invalid();
  const lesson = await lessonDetail(pool, actor, id);
  if (!lesson.author && (actor !== player || !lesson.outcome)) missing();
  const active = await pool.query(
    `SELECT 1 FROM lessons l JOIN lesson_audience r ON r.lesson_id=l.id
    JOIN lesson_responses s ON s.lesson_id=l.id AND s.account_id=r.account_id
    JOIN lesson_attempts a ON a.lesson_id=l.id AND a.account_id=r.account_id WHERE l.id=$1 AND r.account_id=$2
    AND s.status='accepted' AND s.share AND (a.command->>'choice'<>'Skip' OR a.revealed_skip)`,
    [id, player],
  );
  if (!active.rowCount) missing();
  if (input?.action === 'mute' && actor === player) {
    if (typeof input.muted !== 'boolean') invalid();
    await pool.query('UPDATE lesson_responses SET muted=$3 WHERE lesson_id=$1 AND account_id=$2', [
      id,
      player,
      input.muted,
    ]);
  } else if (input?.action === 'resolve') {
    if (!validId(input.id)) invalid();
    const row = await pool.query(
      'UPDATE coach_messages SET resolved=true WHERE id=$1 AND lesson_id=$2 AND player_id=$3 RETURNING id',
      [input.id, id, player],
    );
    if (!row.rowCount) missing();
  } else if (input) {
    if (
      input.action !== 'reply' ||
      !validId(input.id) ||
      !text(input.body, 1500) ||
      !Number.isSafeInteger(input.timeMs) ||
      input.timeMs < 0
    )
      invalid();
    const row = await pool.query(
      `INSERT INTO coach_messages(id,lesson_id,player_id,author_id,time_ms,body)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET id=excluded.id WHERE coach_messages.lesson_id=excluded.lesson_id
      AND coach_messages.player_id=excluded.player_id AND coach_messages.author_id=excluded.author_id AND coach_messages.body=excluded.body
      AND coach_messages.time_ms=excluded.time_ms RETURNING id`,
      [input.id, id, player, actor, input.timeMs, input.body.trim()],
    );
    if (!row.rowCount) conflict();
  }
  return (
    await pool.query(
      `SELECT id,author_id AS "authorId",time_ms AS "timeMs",body,resolved FROM coach_messages
    WHERE lesson_id=$1 AND player_id=$2 ORDER BY created_at,id`,
      [id, player],
    )
  ).rows;
}

export async function practiceHome(pool, actor) {
  const cues = (
    await pool.query(
      `SELECT id,lesson_id AS "lessonId",instruction,situation,exercise,due_at AS "dueAt",minutes,reps,retired
    FROM practice_cues WHERE player_id=$1 ORDER BY retired,due_at,id`,
      [actor],
    )
  ).rows;
  const logs = (
    await pool.query(
      `SELECT f.id,f.cue_id AS "cueId",f.status,f.note,f.session_id AS "sessionId",f.created_at AS "createdAt"
    FROM field_logs f JOIN practice_cues c ON c.id=f.cue_id WHERE c.player_id=$1 ORDER BY f.created_at DESC`,
      [actor],
    )
  ).rows;
  const counts = (
    await pool.query(
      `SELECT count(*) FILTER(WHERE a.command->>'choice'=l.command->>'criterion' OR l.command->'criteria' ? (a.command->>'choice'))::int AS matching,
    count(*)::int AS scored FROM lesson_attempts a JOIN lessons l ON l.id=a.lesson_id
    JOIN lesson_audience r ON r.lesson_id=l.id AND r.account_id=a.account_id
    WHERE a.account_id=$1 AND NOT a.rehearsal AND (l.command->>'criterion' IS NOT NULL OR jsonb_array_length(l.command->'criteria')>0) AND a.command->>'choice' NOT IN ('Skip','Unsure')`,
      [actor],
    )
  ).rows[0];
  const history = (
    await pool.query(
      `SELECT count(*)::int AS assigned,count(*) FILTER(WHERE h.opened)::int AS started,count(*) FILTER(WHERE h.committed)::int AS committed,
    count(*) FILTER(WHERE h.reviewed)::int AS reviewed,count(*) FILTER(WHERE r.account_id IS NULL)::int AS withdrawn,
    count(*) FILTER(WHERE r.account_id IS NOT NULL AND a.command->>'choice'='Skip')::int AS skipped,
    count(*) FILTER(WHERE r.account_id IS NOT NULL AND a.command->>'choice'='Unsure')::int AS unsure,
    count(*) FILTER(WHERE r.account_id IS NOT NULL AND a.rehearsal)::int AS rehearsals FROM assigned_history h LEFT JOIN lesson_audience r ON r.lesson_id=h.lesson_id AND r.account_id=h.player_id
    LEFT JOIN lesson_attempts a ON a.lesson_id=h.lesson_id AND a.account_id=h.player_id WHERE h.player_id=$1`,
      [actor],
    )
  ).rows[0];
  return {
    cues,
    logs,
    counts,
    exercises,
    history: { ...history, fieldAttempts: logs.filter((l) => l.status === 'tried').length },
  };
}

export async function updatePractice(pool, actor, input) {
  if (!validId(input?.id)) invalid();
  if (input.action === 'cue') {
    const { instruction, situation, minutes, reps, lessonId } = input;
    const due = new Date(input.dueAt);
    if (
      !text(instruction, 400) ||
      !Object.hasOwn(exercises, situation) ||
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 120 ||
      !Number.isInteger(reps) ||
      reps < 1 ||
      reps > 200 ||
      !Number.isFinite(due.getTime())
    )
      invalid();
    const exercise = input.exercise || exercises[situation];
    if (!text(exercise, 1200)) invalid();
    if (lessonId) {
      const lesson = await lessonDetail(pool, actor, lessonId);
      if (!lesson.outcome) missing();
    }
    const result = await pool.query(
      `INSERT INTO practice_cues(id,player_id,lesson_id,instruction,situation,exercise,due_at,minutes,reps)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(id) DO UPDATE SET instruction=excluded.instruction,exercise=excluded.exercise,
      due_at=excluded.due_at,minutes=excluded.minutes,reps=excluded.reps,situation=excluded.situation WHERE practice_cues.player_id=excluded.player_id
      AND practice_cues.lesson_id IS NOT DISTINCT FROM excluded.lesson_id RETURNING id`,
      [
        input.id,
        actor,
        lessonId || null,
        instruction.trim(),
        situation,
        exercise.trim(),
        due,
        minutes,
        reps,
      ],
    );
    if (!result.rowCount) conflict();
  } else if (input.action === 'retire') {
    if (
      !(
        await pool.query(
          'UPDATE practice_cues SET retired=true WHERE id=$1 AND player_id=$2 RETURNING id',
          [input.id, actor],
        )
      ).rowCount
    )
      missing();
  } else if (input.action === 'log') {
    if (
      !validId(input.cueId) ||
      !['tried', 'no opportunity', 'unsure'].includes(input.status) ||
      typeof input.note !== 'string' ||
      input.note.length > 1200
    )
      invalid();
    if (
      input.sessionId &&
      (!validId(input.sessionId) ||
        !(
          await pool.query('SELECT 1 FROM sessions WHERE id=$1 AND owner_id=$2', [
            input.sessionId,
            actor,
          ])
        ).rowCount)
    )
      missing();
    const result = await pool.query(
      `INSERT INTO field_logs(id,cue_id,status,note,session_id) SELECT $1,id,$4,$5,$6
      FROM practice_cues WHERE id=$2 AND player_id=$3 AND NOT retired ON CONFLICT(id) DO UPDATE SET id=excluded.id
      WHERE field_logs.cue_id=excluded.cue_id AND field_logs.status=excluded.status AND field_logs.note=excluded.note
      AND field_logs.session_id IS NOT DISTINCT FROM excluded.session_id RETURNING id`,
      [input.id, input.cueId, actor, input.status, input.note, input.sessionId || null],
    );
    if (!result.rowCount) conflict();
  } else invalid();
  return { id: input.id };
}
