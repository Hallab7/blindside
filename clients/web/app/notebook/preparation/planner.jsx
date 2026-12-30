'use client';
import { useState } from 'react';
import Link from 'next/link';
export default function Planner({ initial, cues }) {
  const [plan, setPlan] = useState(initial),
    [message, setMessage] = useState('');
  async function change(input) {
    try {
      const response = await fetch('/v1/preparation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error();
      setPlan(await response.json());
      setMessage('Preparation updated.');
    } catch {
      setMessage('Could not update preparation.');
    }
  }
  const saved = new Set(plan.memories.map((c) => c.id));
  return (
    <div className="workspace-grid">
      <section className="stack">
        <h2>Five-minute set</h2>
        <p>
          Preparation is {plan.state}.{' '}
          {plan.nextRun && plan.enabled && 'Next check ' + new Date(plan.nextRun).toLocaleString()}
        </p>
        {plan.decisions.map((d) => (
          <article className="card" key={d.id}>
            <Link href={'/notebook/studio/' + d.id}>{d.question}</Link>
            <p>{d.rehearsal ? 'Rehearsal' : 'Decision'}</p>
            <button onClick={() => change({ action: 'dismiss', id: d.id })}>Dismiss decision</button>
          </article>
        ))}
        {!plan.decisions.length && (
          <p>
            No prepared decisions. <Link href="/notebook/practice">Choose a field exercise</Link>
          </p>
        )}
        <button onClick={() => location.reload()}>Refresh prepared set</button>
        <h2>Remembered cues</h2>
        {cues.map((c) => (
          <p key={c.id}>
            {c.instruction}{' '}
            <button
              onClick={() => change({ action: saved.has(c.id) ? 'forget' : 'remember', id: c.id })}
            >
              {saved.has(c.id) ? 'Forget' : 'Remember for 30 days'}
            </button>
          </p>
        ))}
      </section>
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          change({
            action: 'schedule',
            enabled: true,
            runtime: f.get('runtime'),
            nextRun: f.get('date') ? new Date(f.get('date')).toISOString() : new Date().toISOString(),
          });
        }}
      >
        <h2>Daily preparation</h2>
        <label>
          Run preparation on
          <select name="runtime" defaultValue={plan.runtime}>
            <option value="local">Local service</option>
            <option value="sprite" disabled={!plan.spriteAvailable}>
              Personal Fly.io Sprite
            </option>
          </select>
        </label>
        <label>
          First check (leave blank to start now)
          <input type="datetime-local" name="date" />
        </label>
        <button>Enable daily preparation</button>
        {plan.enabled && (
          <button
            type="button"
            onClick={() =>
              change({
                action: 'schedule',
                enabled: false,
                runtime: plan.runtime,
                nextRun: new Date().toISOString(),
              })
            }
          >
            Pause preparation
          </button>
        )}
        <p role="status">{message}</p>
      </form>
    </div>
  );
}
