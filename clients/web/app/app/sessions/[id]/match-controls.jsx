'use client';
import { useState } from 'react';
import RecordingUpload from './recording-upload';
import Recorder from './recorder';

export default function MatchControls({ sessionId, owner, initial }) {
  const [timeline, setTimeline] = useState(initial);
  const [period, setPeriod] = useState(initial.periods.at(-1)?.id ?? '');
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const root = '/v1/sessions/' + sessionId + '/timeline';
  async function change(input) {
    setBusy(true);
    try {
      const headers = { 'Content-Type': 'application/json', 'X-Expected-Account': owner };
      const result = await fetch(root, { method: 'POST', headers, body: JSON.stringify(input) });
      if (!result.ok) throw new Error();
      const response = await fetch(root, { headers });
      if (!response.ok) throw new Error();
      setTimeline(await response.json());
      setMessage('');
      if (input.action === 'period') setPeriod(input.id);
    } catch {
      setMessage('The timeline could not be saved. Refresh and retry.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="stack">
      <h2>Match timeline</h2>
      <Recorder sessionId={sessionId} owner={owner} />
      <details>
        <summary>Import a full recording</summary>
        <RecordingUpload full sessionId={sessionId} owner={owner} />
      </details>
      {timeline.metadata.map((item) => (
        <p key={item.id}>
          {item.name} · {item.data.width} × {item.data.height} · {item.data.codec} ·{' '}
          {(item.data.durationMs / 1000).toFixed(1)} s
          {item.data.needsTimingReview ? ' · Check variable frame timing' : ''}
        </p>
      ))}
      <details>
        <summary>Add a period</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            change({
              action: 'period',
              id: crypto.randomUUID(),
              name: data.get('name'),
              direction: data.get('direction'),
            });
          }}
        >
          <label>
            Period name
            <input name="name" required maxLength={80} />
          </label>
          <label>
            Attacking direction
            <select name="direction">
              <option value="right">Right</option>
              <option value="left">Left</option>
            </select>
          </label>
          <button disabled={busy}>Save period</button>
        </form>
      </details>
      {timeline.periods.length > 0 && (
        <>
          <label>
            Active period
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              {timeline.periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.direction}
                </option>
              ))}
            </select>
          </label>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              change({
                action: 'mark',
                id: crypto.randomUUID(),
                periodId: period,
                offsetMs: Math.round(Number(data.get('offset')) * 1000),
                label: data.get('label'),
                pressure: data.get('pressure'),
                role: data.get('role'),
              });
            }}
          >
            <label>
              Marker label
              <input name="label" required maxLength={160} />
            </label>
            <label>
              Period time (seconds)
              <input type="number" name="offset" min="0" step=".001" required />
            </label>
            <label>
              Player role
              <input name="role" maxLength={80} />
            </label>
            <label>
              Pressure
              <input name="pressure" maxLength={80} />
            </label>
            <button disabled={busy}>Add sideline marker</button>
          </form>
          <label>
            Find a marker
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <ul className="list">
            {timeline.marks
              .filter(
                (m) =>
                  m.periodId === period &&
                  query
                    .toLowerCase()
                    .split(/\s+/)
                    .every((term) => [m.label, m.role, m.pressure].join(' ').toLowerCase().includes(term)),
              )
              .map((m) => (
                <li key={m.id}>
                  <strong>{m.label}</strong> · {m.offsetMs / 1000}s ·{' '}
                  {[m.role, m.pressure].filter(Boolean).join(' · ')}
                  <details>
                    <summary>Correct marker</summary>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        change({
                          action: 'correct',
                          id: m.id,
                          offsetMs: Math.round(Number(new FormData(e.currentTarget).get('t')) * 1000),
                        });
                      }}
                    >
                      <label>
                        Corrected seconds
                        <input
                          name="t"
                          type="number"
                          min="0"
                          step=".001"
                          required
                          defaultValue={m.offsetMs / 1000}
                        />
                      </label>
                      <button disabled={busy}>Save correction</button>
                    </form>
                  </details>
                  <button disabled={busy} onClick={() => change({ action: 'undo', id: m.id })}>
                    Undo marker
                  </button>
                </li>
              ))}
          </ul>
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
