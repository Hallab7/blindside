'use client';
import { useState } from 'react';

export default function Practice({ home, sessions, lessons, initialLesson }) {
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [situation, setSituation] = useState('solo');
  const [exercise, setExercise] = useState(home.exercises.solo);
  async function change(input) {
    setBusy(true);
    try {
      const response = await fetch('/v1/practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error();
      location.reload();
    } catch {
      setMessage('Could not save this practice change.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="workspace-grid">
      <section className="stack">
        <h2>Practice plan</h2>
        {!home.cues.length && <p>Choose one cue to try in your next session.</p>}
        {home.cues.map((c) => (
          <article key={c.id} className="card stack">
            <h3>{c.instruction}</h3>
            <p>{c.exercise}</p>
            <p>
              {c.minutes} min · {c.reps} reps · {new Date(c.dueAt).toLocaleString()} ·{' '}
              {c.retired ? 'Retired' : 'Active'}
            </p>
            {!c.retired && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    change({
                      action: 'log',
                      id: crypto.randomUUID(),
                      cueId: c.id,
                      status: d.get('status'),
                      note: d.get('note'),
                      sessionId: d.get('session') || null,
                    });
                  }}
                >
                  <label>
                    Field outcome
                    <select name="status">
                      <option value="tried">Tried the cue</option>
                      <option value="no opportunity">No opportunity</option>
                      <option value="unsure">Unsure</option>
                    </select>
                  </label>
                  <label>
                    Practice note
                    <textarea name="note" maxLength={1200} />
                  </label>
                  <label>
                    Linked match
                    <select name="session">
                      <option value="">No recording</option>
                      {sessions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.draft.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button disabled={busy}>Log field practice</button>
                </form>
                <button disabled={busy} onClick={() => change({ action: 'retire', id: c.id })}>
                  Retire cue
                </button>
              </>
            )}
            <ul>
              {home.logs
                .filter((log) => log.cueId === c.id)
                .map((log) => (
                  <li key={log.id}>
                    {log.status} · {log.note}
                    {log.sessionId && <a href={'/notebook/sessions/' + log.sessionId}> Open match</a>}
                  </li>
                ))}
            </ul>
          </article>
        ))}
        <h2>Decision history</h2>
        <dl className="history-counts">
          {Object.entries(home.history).map(([key, value]) => (
            <div key={key}>
              <dt>{key === 'fieldAttempts' ? 'Tried on the pitch' : key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p>
          {home.counts.scored
            ? home.counts.matching +
              ' of ' +
              home.counts.scored +
              ' scored responses matched the coach’s rubric.'
            : 'No scored first responses yet.'}
        </p>
      </section>
      <section className="card stack" id="new-cue">
        <h2>New practice cue</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            change({
              action: 'cue',
              id: crypto.randomUUID(),
              situation,
              exercise,
              instruction: d.get('instruction'),
              lessonId: d.get('lesson') || null,
              dueAt: new Date(d.get('due')).toISOString(),
              minutes: Number(d.get('minutes')),
              reps: Number(d.get('reps')),
            });
          }}
        >
          <label>
            What will you try?
            <input name="instruction" maxLength={400} required />
          </label>
          <label>
            Situation
            <select
              value={situation}
              onChange={(e) => {
                setSituation(e.target.value);
                setExercise(home.exercises[e.target.value]);
              }}
            >
              {Object.keys(home.exercises).map((key) => (
                <option key={key}>{key}</option>
              ))}
            </select>
          </label>
          <label>
            Field exercise
            <textarea
              value={exercise}
              onChange={(e) => setExercise(e.target.value)}
              required
              maxLength={1200}
            />
          </label>
          <label>
            Related decision
            <select name="lesson" defaultValue={initialLesson || ""}>
              <option value="">Independent field practice</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.question}
                </option>
              ))}
            </select>
          </label>
          <label>
            Practice date
            <input name="due" type="datetime-local" required />
          </label>
          <label>
            Minutes
            <input type="number" name="minutes" defaultValue="5" min="1" max="120" required />
          </label>
          <label>
            Repetitions
            <input type="number" name="reps" defaultValue="5" min="1" max="200" required />
          </label>
          <button className="primary" disabled={busy}>
            Save practice cue
          </button>
        </form>
        <p role="status">{message}</p>
      </section>
    </div>
  );
}
