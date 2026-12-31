'use client';
import { sendAttachment } from '../../../lib/send-attachment';
import { useEffect, useState } from 'react';

export default function Contributions({ initial, host = false }) {
  return (
    <section className="stack">
      {host && <h2>Incoming camera angles</h2>}
      {!initial.length && (
        <p>
          {host ? 'No camera angles have arrived.' : 'Accepted camera invitations will appear here.'}
        </p>
      )}
      {initial.map((row) => (
        <Contribution key={row.id} row={row} host={host} />
      ))}
    </section>
  );
}

function Contribution({ row, host }) {
  const [state, setState] = useState(row.state);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [end, setEnd] = useState('');
  const root = '/v1/contributions/' + row.id;
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function action(data) {
    const response = await fetch(root, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok)
      throw new Error('Could not save this decision. Check the permission dates and refresh the page.');
    const next = await response.json();
    setState(next.state);
  }
  async function run(work) {
    setBusy(true);
    setMessage('');
    try {
      await work();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    await run(async () => {
      const movie = fields.get('movie');
      if (!(movie instanceof File) || !movie.size || movie.size > 32 * 1024 * 1024)
        throw new Error('Choose a video up to 32 MiB.');
      await action({
        action: 'consent',
        sessionId: row.sessionId,
        terms: {
          purpose: 'private-training',
          audience: 'session-host',
          adultConfirmed: fields.has('adult'),
          participants: fields.get('participants'),
          venue: fields.get('venue'),
          audio: fields.has('audio'),
          startMs: Math.round(Number(fields.get('start')) * 1000),
          endMs: Math.round(Number(end) * 1000),
          expiresAt: new Date(fields.get('expiry') + 'T23:59:59').toISOString(),
        },
      });
      const response = await sendAttachment(root + '/movie', { method: 'PUT', body: movie });
      if (!response.ok) throw new Error('The clip could not be prepared. Check the range and retry.');
      setState((await response.json()).state);
      setFile(null);
      setPreview('');
    });
  }
  const active = ['pending', 'accepted'].includes(state);
  return (
    <article className="card stack">
      <h3>
        {row.period} · {row.angle}
      </h3>
      <p>Contribution status · {state}</p>
      {!host && ['claimed', 'ready'].includes(state) && (
        <details>
          <summary>Correct offline camera label</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              run(async () => {
                await action({
                  action: 'relabel',
                  sessionId: row.sessionId,
                  period: data.get('period'),
                  angle: data.get('angle'),
                  confirmed: data.has('correct'),
                });
                location.reload();
              });
            }}
          >
            <label>
              Period
              <input name="period" defaultValue={row.period} required />
            </label>
            <label>
              Angle
              <input name="angle" defaultValue={row.angle} required />
            </label>
            <label>
              <input type="checkbox" name="correct" required /> I checked the session and camera label.
            </label>
            <button disabled={busy}>Save corrected label</button>
          </form>
        </details>
      )}
      {!host && ['claimed', 'ready'].includes(state) && (
        <form className="stack" onSubmit={submit}>
          <p>
            Only the host can review the submitted range for private football training. Permission
            expires on the date you choose.
          </p>
          <label>
            Your video
            <input
              name="movie"
              type="file"
              accept="video/*"
              required
              onChange={(e) => {
                setEnd('');
                setFile(e.target.files[0]);
              }}
            />
          </label>
          {preview && (
            <video
              controls
              src={preview}
              onLoadedMetadata={(e) => {
                const seconds = e.target.duration;
                if (Number.isFinite(seconds))
                  setEnd((current) => current || String(Math.floor(seconds * 1000) / 1000));
              }}
            />
          )}
          <label>
            From (seconds)
            <input name="start" type="number" min="0" step=".001" defaultValue="0" required />
          </label>
          <label>
            To (seconds)
            <input
              type="number"
              min=".001"
              step=".001"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              required
            />
          </label>
          <label>
            Participant permission reference
            <input name="participants" maxLength={200} required />
          </label>
          <label>
            Venue permission reference
            <input name="venue" maxLength={200} required />
          </label>
          <label>
            Permission ends
            <input
              name="expiry"
              type="date"
              required
              defaultValue={new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)}
            />
          </label>
          <label>
            <input name="audio" type="checkbox" /> Include sound in the submitted range
          </label>
          <label>
            <input name="adult" type="checkbox" required /> I confirm adult participation and permission
            for this use.
          </label>
          <button className="primary" disabled={busy}>
            Submit permitted range
          </button>
        </form>
      )}
      {active && <video controls preload="metadata" src={root + '/movie'} />}
      {row.terms && (
        <p>
          {row.terms.startMs / 1000}–{row.terms.endMs / 1000} seconds ·{' '}
          {row.terms.audio ? 'Sound permitted' : 'Muted'} · private host review
        </p>
      )}
      {active && !host && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const date = new FormData(e.currentTarget).get('expiry');
            run(async () => {
              await action({ action: 'shorten', expiresAt: new Date(date).toISOString() });
              location.reload();
            });
          }}
        >
          <label>
            Shorten permission until
            <input type="datetime-local" name="expiry" required />
          </label>
          <button disabled={busy}>Change expiry</button>
        </form>
      )}
      <div className="row">
        {host && state === 'pending' && (
          <>
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await action({ action: 'accept' });
                  location.reload();
                })
              }
            >
              Accept angle
            </button>
            <button disabled={busy} onClick={() => run(() => action({ action: 'decline' }))}>
              Decline angle
            </button>
          </>
        )}
        {!host && ['claimed', 'ready', 'pending', 'accepted'].includes(state) && (
          <button disabled={busy} onClick={() => run(() => action({ action: 'withdraw' }))}>
            Withdraw contribution
          </button>
        )}
        {active && (
          <button disabled={busy} onClick={() => run(() => action({ action: 'dispute' }))}>
            Dispute permission
          </button>
        )}
      </div>
      {message && <p role="alert">{message}</p>}
    </article>
  );
}
