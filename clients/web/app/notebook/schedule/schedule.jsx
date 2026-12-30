'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import TeamCalendar from './team-calendar';

export default function Schedule({ initial, device, teams }) {
  const [data, setData] = useState(initial),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [left, setLeft] = useState(0),
    [editing, setEditing] = useState(null);
  const anchor = useRef(0),
    t = data.timer;
  useEffect(() => {
    const base =
      t.state === 'running' ? Math.max(0, new Date(t.endsAt).getTime() - t.now) : t.remainingMs;
    anchor.current = performance.now();
    const tick = () =>
      setLeft(
        Math.ceil(
          Math.max(0, base - (t.state === 'running' ? performance.now() - anchor.current : 0)) / 1000,
        ),
      );
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [t]);
  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      try {
        const r = await fetch('/v1/schedule');
        if (r.ok && mounted) setData(await r.json());
      } catch {}
    };
    const id = setInterval(refresh, 10000);
    window.addEventListener('focus', refresh);
    return () => {
      mounted = false;
      clearInterval(id);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  async function change(path, input) {
    setBusy(true);
    try {
      const r = await fetch('/v1/' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!r.ok)
        throw new Error(
          r.status === 409
            ? 'Another device changed this item. Refresh before trying again.'
            : 'Could not save the change.',
        );
      const next = await fetch('/v1/schedule');
      if (next.ok) setData(await next.json());
      setMessage('Saved.');
      setEditing(null);
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  const clock = (action, more = {}) =>
    change('timer', { id: crypto.randomUUID(), revision: t.revision, action, ...more });
  const active = ['paused', 'running'].includes(t.state);
  return (
    <div className="workspace-grid">
      <section className="stack">
        <h2>Training calendar</h2>
        {data.sessions.map((s) => (
          <article className="card" key={s.series + s.ordinal}>
            <h3>{s.label}</h3>
            <p>
              {s.local.replace('T', ' ')} · {s.zone}
            </p>
            {s.editable ? (
              <>
                <button onClick={() => setEditing(s)}>Edit occurrence</button>
                <button
                  disabled={busy}
                  onClick={() =>
                    change('schedule', {
                      action: 'cancel',
                      series: s.series,
                      revision: s.revision,
                      from: s.ordinal,
                    })
                  }
                >
                  Cancel occurrence
                </button>
              </>
            ) : (
              <p>Team training</p>
            )}
          </article>
        ))}
        <form
          className="card stack"
          key={editing?.series + ':' + editing?.ordinal}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            change('schedule', {
              action: 'save',
              series: editing?.series ?? crypto.randomUUID(),
              from: editing?.ordinal ?? 0,
              revision: editing?.revision ?? 0,
              ...(f.get('teamId') ? { teamId: f.get('teamId'), recipients: f.getAll('recipient') } : {}),
              label: f.get('label'),
              local: f.get('local'),
              zone: f.get('zone'),
              fold: f.get('fold'),
              weeks: Number(f.get('weeks')),
              future: f.has('future'),
            });
          }}
        >
          <h3>{editing ? 'Edit training' : 'Schedule training'}</h3>
          {!editing && <TeamCalendar teams={teams} />}
          <label>
            Session name
            <input name="label" defaultValue={editing?.label} required maxLength={160} />
          </label>
          <label>
            Venue date and time
            <input
              type="datetime-local"
              name="local"
              defaultValue={editing?.local.slice(0, 16)}
              required
            />
          </label>
          <label>
            Venue time zone
            <input
              name="zone"
              defaultValue={editing?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone}
              required
            />
          </label>
          <label>
            Weekly occurrences
            <input type="number" name="weeks" min="1" max="52" defaultValue="1" required />
          </label>
          <label>
            Repeated local time
            <select name="fold">
              <option>earlier</option>
              <option>later</option>
            </select>
          </label>
          {editing && (
            <label>
              <input type="checkbox" name="future" />
              Replace future occurrences
            </label>
          )}
          <button disabled={busy}>Save schedule</button>
        </form>
      </section>
      <section className="stack">
        <div className="card stack">
          <h2>Interval timer</h2>
          <p role="timer">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} · {t.state}
          </p>
          {!active ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                clock('start', { seconds: Number(new FormData(e.currentTarget).get('seconds')) });
              }}
            >
              <label>
                Interval seconds
                <input name="seconds" type="number" min="1" max="7200" defaultValue="60" required />
              </label>
              <button disabled={busy}>Start interval</button>
            </form>
          ) : t.deviceId !== device ? (
            <button disabled={busy} onClick={() => clock('takeover', { confirm: true })}>
              Take over timer on this device
            </button>
          ) : (
            <div className="row">
              {[t.state === 'paused' ? 'resume' : 'pause', 'extend', 'finish'].map((action) => (
                <button key={action} disabled={busy} onClick={() => clock(action)}>
                  {action === 'extend' ? 'Add 30 seconds' : action}
                </button>
              ))}
            </div>
          )}
        </div>
        <h2>Inbox</h2>
        {!data.events.length && <p>No current updates.</p>}
        {data.events.map((e) => (
          <article className="card" key={e.key}>
            <Link href={e.path}>{e.label}</Link>
            <div className="row">
              <button disabled={busy} onClick={() => change('inbox', { key: e.key, action: 'read' })}>
                Mark read
              </button>
              <button disabled={busy} onClick={() => change('inbox', { key: e.key, action: 'snooze' })}>
                Snooze 15 min
              </button>
            </div>
          </article>
        ))}
        <p role="status">{message}</p>
      </section>
    </div>
  );
}
