import { transaction } from './transaction.mjs';
import { RequestProblem } from '../src/contracts.mjs';
import { validId } from './workspace.mjs';
import { occurrences } from '../src/calendar.mjs';
import { lessonsFor } from './lessons.mjs';

const invalid = () => {
  throw new RequestProblem('invalid_request', 400);
};
const conflict = () => {
  throw new RequestProblem('operation_conflict', 409);
};
const projection =
  'device_id AS "deviceId",revision,state,ends_at AS "endsAt",remaining_ms AS "remainingMs"';

export async function timer(pool, actor, input) {
  return transaction(pool, async (db) => {
    const owner = actor.accountId;
    await db.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE', [owner]);
    const now = (await db.query('SELECT clock_timestamp() AS time')).rows[0].time.getTime();
    await db.query(
      `UPDATE interval_timers SET state='finished',remaining_ms=0,ends_at=NULL,revision=revision+1 WHERE owner_id=$1 AND state='running' AND ends_at<=to_timestamp($2::float8/1000)`,
      [owner, now],
    );
    const old = (
      await db.query('SELECT ' + projection + ' FROM interval_timers WHERE owner_id=$1', [owner])
    ).rows[0] ?? { revision: 0, state: 'idle', remainingMs: 0 };
    if (!input) return { ...old, now };
    if (!validId(input.id)) invalid();
    const previous = (
      await db.query(
        'SELECT device_id=$3 AND input=$4 AS same,result FROM timer_commands WHERE owner_id=$1 AND id=$2',
        [owner, input.id, actor.deviceId, input],
      )
    ).rows[0];
    if (previous) {
      if (!previous.same) conflict();
      return previous.result;
    }
    if (old.revision !== input.revision) conflict();
    const active = ['running', 'paused'].includes(old.state);
    if (active && old.deviceId !== actor.deviceId && input.action !== 'takeover') conflict();
    let remaining = old.endsAt ? Math.max(0, old.endsAt.getTime() - now) : old.remainingMs,
      state = old.state;
    switch (input.action) {
      case 'start':
        if (active || !Number.isInteger(input.seconds) || input.seconds < 1 || input.seconds > 7200)
          invalid();
        remaining = input.seconds * 1000;
        state = 'running';
        break;
      case 'takeover':
        if (!active || input.confirm !== true) invalid();
        break;
      case 'pause':
        if (state !== 'running') conflict();
        state = 'paused';
        break;
      case 'resume':
        if (state !== 'paused') conflict();
        state = 'running';
        break;
      case 'extend':
        if (!active || remaining + 30000 > 7200000) conflict();
        remaining += 30000;
        break;
      case 'finish':
        if (!active) conflict();
        remaining = 0;
        state = 'finished';
        break;
      default:
        invalid();
    }
    const result = {
      deviceId: actor.deviceId,
      revision: old.revision + 1,
      state,
      endsAt: state === 'running' ? new Date(now + remaining).toISOString() : null,
      remainingMs: remaining,
      now,
    };
    await db.query(
      `INSERT INTO interval_timers VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(owner_id) DO UPDATE SET device_id=excluded.device_id,revision=excluded.revision,
      state=excluded.state,ends_at=excluded.ends_at,remaining_ms=excluded.remaining_ms`,
      [owner, result.deviceId, result.revision, result.state, result.endsAt, remaining],
    );
    await db.query('INSERT INTO timer_commands VALUES($1,$2,$3,$4,$5)', [
      owner,
      input.id,
      actor.deviceId,
      input,
      result,
    ]);
    return result;
  });
}

export async function saveSchedule(pool, owner, input) {
  if (!validId(input?.series) || !Number.isInteger(input.from) || input.from < 0 || input.from > 51)
    invalid();
  let dates = [];
  if (input.action === 'save') {
    if (typeof input.label !== 'string' || !input.label.trim() || input.label.length > 160) invalid();
    try {
      dates = occurrences(input);
    } catch {
      invalid();
    }
    if (input.from + dates.length > 52) invalid();
  } else if (input.action !== 'cancel') invalid();
  return transaction(pool, async (db) => {
    await db.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE', [owner]);
    const prior = await db.query(
      'SELECT revision,instant<=now() AS past FROM practice_occurrences WHERE owner_id=$1 AND series=$2 AND ordinal=$3',
      [owner, input.series, input.from],
    );
    if (input.revision !== (prior.rows[0]?.revision ?? 0) || prior.rows[0]?.past) conflict();
    if (input.teamId != null) {
      if (
        input.action !== 'save' ||
        input.from !== 0 ||
        prior.rowCount ||
        !validId(input.teamId) ||
        !Array.isArray(input.recipients) ||
        !input.recipients.length ||
        input.recipients.length > 100 ||
        !input.recipients.every(validId) ||
        new Set(input.recipients).size !== input.recipients.length
      )
        invalid();
      const audience = await db.query(
        `INSERT INTO scheduled_recipients(owner_id,series,author_tenure,recipient_tenure)
        SELECT $1,$2,a.tenure_id,m.tenure_id FROM team_memberships a JOIN team_memberships m USING(workspace_id)
        WHERE a.account_id=$1 AND a.workspace_id=$3 AND a.role IN ('manager','coach') AND m.account_id=ANY($4::uuid[])`,
        [owner, input.series, input.teamId, input.recipients],
      );
      if (audience.rowCount !== input.recipients.length) conflict();
    }
    if (input.action === 'cancel' || input.future === true)
      await db.query(
        `UPDATE practice_occurrences SET cancelled=true,revision=revision+1 WHERE owner_id=$1 AND series=$2
      AND (ordinal=$3 OR ($4 AND ordinal>=$3)) AND instant>now()`,
        [owner, input.series, input.from, input.future === true],
      );
    for (const [index, date] of dates.entries()) {
      await db.query(
        `INSERT INTO practice_occurrences(owner_id,series,ordinal,label,zone,wall_time,instant) VALUES($1,$2,$3,$4,$5,$6,$7)
        ON CONFLICT(owner_id,series,ordinal) DO UPDATE SET label=excluded.label,zone=excluded.zone,wall_time=excluded.wall_time,instant=excluded.instant,
        cancelled=false,revision=practice_occurrences.revision+1 WHERE practice_occurrences.instant>now()`,
        [
          owner,
          input.series,
          input.from + index,
          input.label.trim(),
          input.zone,
          date.local,
          date.instant,
        ],
      );
    }
    return { series: input.series, dates };
  });
}

export async function scheduleHome(pool, actor) {
  const owner = actor.accountId;
  const sessions = (
    await pool.query(
      `SELECT p.series,p.ordinal,p.label,p.zone,p.wall_time AS local,p.instant,p.revision,p.owner_id=$1 AS editable
       FROM practice_occurrences p WHERE NOT p.cancelled AND p.instant>now()-interval '1 day'
       AND (p.owner_id=$1 OR EXISTS(SELECT 1 FROM scheduled_recipients r
         JOIN team_memberships a ON a.tenure_id=r.author_tenure AND a.role IN ('manager','coach')
         JOIN team_memberships m ON m.tenure_id=r.recipient_tenure AND m.workspace_id=a.workspace_id
         WHERE r.owner_id=p.owner_id AND r.series=p.series AND m.account_id=$1))
       ORDER BY p.instant,p.series,p.ordinal`,
      [owner],
    )
  ).rows;
  const events = [];
  function add(kind, id, label, path, due) {
    events.push({ kind, key: kind + '/' + id, label, path, due });
  }
  for (const s of sessions) {
    const instant = new Date(s.instant).getTime(),
      upcoming = instant > Date.now();
    add(
      upcoming ? 'N01' : 'N10',
      s.series + '/' + s.ordinal + '/' + s.revision,
      s.label,
      '/notebook/schedule',
      new Date(instant + (upcoming ? -60 : 30) * 60000),
    );
  }
  const local = await pool.query(
    'SELECT kind,entity FROM device_events WHERE owner_id=$1 AND device_id=$2 AND expires_at>now()',
    [owner, actor.deviceId],
  );
  const destinations = {
    N03: ['Transfer needs attention', '/notebook/library'],
    N11: ['Review offline download', '/offline/index.html'],
    N12: ['Personal export prepared', '/notebook/account'],
  };
  for (const event of local.rows) add(event.kind, event.entity, ...destinations[event.kind]);
  const queries = [
    [
      'N02',
      'Team invitation',
      '/notebook/teams',
      'SELECT id FROM team_offers WHERE email=(SELECT email FROM accounts WHERE id=$1) AND expires_at>now()',
    ],
    [
      'N03',
      'Unfinished match upload',
      '/notebook',
      "SELECT session_id AS id FROM original_uploads WHERE owner_id=$1 AND source_id IS NULL AND updated_at<now()-interval '5 minutes'",
    ],
    [
      'N04',
      'Camera alignment needs review',
      '/notebook',
      `SELECT DISTINCT ON(m.period_id,m.source_a,m.source_b) m.id,m.result FROM angle_maps m JOIN sessions s ON m.session_id=s.id WHERE s.owner_id=$1 ORDER BY m.period_id,m.source_a,m.source_b,m.revision DESC`,
    ],
    [
      'N05',
      'Preparation is ready',
      '/notebook/preparation',
      "SELECT last_run::text AS id FROM preparation_settings WHERE owner_id=$1 AND enabled AND state='ready'",
    ],
    [
      'N07',
      'Coach discussion updated',
      '/notebook/studio',
      `SELECT m.id FROM coach_messages m JOIN lessons l ON l.id=m.lesson_id JOIN lesson_audience r ON r.lesson_id=l.id AND r.account_id=m.player_id
      JOIN lesson_responses a ON a.lesson_id=m.lesson_id AND a.account_id=m.player_id WHERE m.player_id=$1 AND m.author_id<>$1 AND a.share AND NOT a.muted AND NOT m.resolved`,
    ],
    [
      'N08',
      'Field practice is due',
      '/notebook/practice',
      "SELECT id FROM practice_cues WHERE player_id=$1 AND NOT retired AND due_at BETWEEN now()-interval '1 day' AND now()",
    ],
    [
      'N12',
      'Partner delivery updated',
      '/notebook/preparation',
      "SELECT id FROM partner_jobs WHERE owner_id=$1 AND provider='box'",
    ],
    [
      'N13',
      'Signed-in device',
      '/notebook',
      'SELECT id FROM device_sessions WHERE account_id=$1 AND expires_at>now()',
    ],
  ];
  await Promise.all(
    queries.map(async ([kind, label, path, sql]) => {
      for (const r of (await pool.query(sql, [owner])).rows) {
        if (kind === 'N04' && r.result.verified) continue;
        add(kind, r.id, label, path);
      }
    }),
  );
  for (const lesson of await lessonsFor(pool, owner))
    if (!lesson.author && !lesson.attemptId)
      add('N06', lesson.id, 'Decision assigned', '/notebook/studio/' + lesson.id, lesson.dueAt ?? undefined);
  const active = await timer(pool, actor);
  if (active.state !== 'idle') add('N09', active.revision, 'Interval ' + active.state, '/notebook/schedule');
  const actions = (
    await pool.query(
      'SELECT event_key FROM inbox_actions WHERE owner_id=$1 AND (read OR snoozed_until>now())',
      [owner],
    )
  ).rows;
  const hidden = new Set(actions.map((a) => a.event_key));
  return {
    sessions,
    timer: active,
    events: events.filter((e) => !hidden.has(e.key)).sort((a, b) => a.key.localeCompare(b.key)),
  };
}

export async function inboxAction(pool, actor, input) {
  if (!['read', 'snooze'].includes(input?.action) || typeof input.key !== 'string') invalid();
  if (!(await scheduleHome(pool, actor)).events.some((e) => e.key === input.key)) conflict();
  await pool.query(
    `INSERT INTO inbox_actions VALUES($1,$2,$3,CASE WHEN $3 THEN NULL ELSE now()+interval '15 minutes' END)
    ON CONFLICT(owner_id,event_key) DO UPDATE SET read=excluded.read,snoozed_until=excluded.snoozed_until`,
    [actor.accountId, input.key, input.action === 'read'],
  );
  return { key: input.key };
}
