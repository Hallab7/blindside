'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import PrivateFilm from '../../private-film';

export default function Author({ session, maps, reviews, versions, marked }) {
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const [duration, setDuration] = useState(null);
  const preview = useRef(null);
  const pending = useRef(null);
  useEffect(() => {
    if (Number.isFinite(preview.current?.duration)) setDuration(Math.floor(preview.current.duration * 1000));
  }, [marked?.id]);
  if (!session.sources.length) return null;
  async function save(event) {
    event.preventDefault();
    const d = new FormData(event.currentTarget);
    const input = {
      sourceId: d.get('source'),
      teamReviewId: d.get('review') || null,
      reviewB: d.get('reviewB') || null,
      mapId: d.get('map') || null,
      previousId: d.get('previous') || null,
      question: d.get('question'),
      criteria: d
        .get('criterion')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      options: d
        .get('options')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      outcome: d.get('outcome'),
      startMs: Math.round(Number(d.get('start')) * 1000),
      cutMs: Math.round(Number(d.get('cut')) * 1000),
      endMs: Math.round(Number(d.get('end')) * 1000),
      reviewedPrompt: d.has('neutral'),
    };
    if (d.get('due')) input.dueAt = new Date(d.get('due')).toISOString();
    const key = JSON.stringify(input);
    if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    try {
      const response = await fetch('/v1/lessons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, id: pending.current.id }),
      });
      if (!response.ok)
        throw new Error(
          'Publication failed. Check the range, time units, source permissions and any selected alignment.',
        );
      location.assign('/app/studio/' + (await response.json()).id);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  if (marked) {
    const cutMs = Math.round(marked.playbackUs / 1000);
    const source = session.sources.find((s) => s.id === marked.sourceId);
    const valid = duration !== null && cutMs > 0 && cutMs < duration;
    const cut = cutMs / 1000;
    return (
      <section id="decision-builder" className="guided-author card stack">
        <header>
          <p className="meta">Personal rehearsal · Decision point {cut.toFixed(3)} s</p>
          <h2>Write the question</h2>
          <p>
            Ask what the player would do before the outcome. Give at least two different actions to choose
            from.
          </p>
        </header>
        <form onSubmit={save}>
          <input type="hidden" name="source" value={source.id} />
          <input type="hidden" name="criterion" value="" />
          <input type="hidden" name="cut" value={cut} />
          <label>
            Decision question
            <input
              name="question"
              maxLength={240}
              required
              placeholder="What would you do as the ball arrives?"
            />
          </label>
          <label>
            Neutral choices, one per line
            <textarea name="options" rows={3} required />
          </label>
          <label>
            What happened next?
            <textarea name="outcome" maxLength={1500} required />
          </label>
          <details>
            <summary>Preview the clip range</summary>
            <PrivateFilm
              ref={preview}
              controls
              playsInline
              preload="metadata"
              className="session-film"
              aria-label="Original recording for author rehearsal"
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (Number.isFinite(v.duration)) {
                  setDuration(Math.floor(v.duration * 1000));
                  v.currentTime = cut;
                }
              }}
              src={
                '/v1/sources/' +
                source.id +
                '/recording.' +
                (source.contentType === 'video/webm' ? 'webm' : 'mp4')
              }
            />
          </details>
          {valid && (
            <div className="range-fields">
              <label>
                Approach starts (seconds)
                <input
                  name="start"
                  type="number"
                  min={0}
                  max={(cutMs - 1) / 1000}
                  step=".001"
                  defaultValue={Math.max(0, cutMs - 4000) / 1000}
                  required
                />
              </label>
              <label>
                Reveal ends (seconds)
                <input
                  name="end"
                  type="number"
                  min={(cutMs + 1) / 1000}
                  max={duration / 1000}
                  step=".001"
                  defaultValue={Math.min(duration, cutMs + 4000) / 1000}
                  required
                />
              </label>
            </div>
          )}
          <p className="meta">
            {duration === null
              ? 'Reading clip duration…'
              : valid
                ? 'The reveal starts at your marked decision point.'
                : 'Mark a point with footage on both sides to create the approach and reveal.'}{' '}
            <Link href={'/app/sessions/' + session.id + '?source=' + source.id + '#decision-point'}>
              Choose another point
            </Link>
          </p>
          <label className="check">
            <input type="checkbox" name="neutral" required />I checked the approach and choices for outcome
            clues.
          </label>
          <button className="primary" disabled={busy || !valid}>
            {busy ? 'Preparing decision…' : 'Publish and rehearse'}
          </button>
          {message && <p role="alert">{message}</p>}
        </form>
      </section>
    );
  }
  return (
    <details>
      <summary>Author a decision</summary>
      <form className="card stack" onSubmit={save}>
        <label>
          Approach recording
          <select name="source">
            {session.sources.map((s, i) => (
              <option key={s.id} value={s.id}>
                Recording {i + 1}
              </option>
            ))}
          </select>
        </label>
        <label>
          Audience
          <select name="review">
            <option value="">Personal rehearsal</option>
            {reviews.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} · named recipients
              </option>
            ))}
          </select>
        </label>
        <label>
          Paired reveal
          <select name="map">
            <option value="">Single camera</option>
            {maps
              .filter((v) => v.result.verified)
              .map((v) => (
                <option key={v.id} value={v.id}>
                  Verified alignment · revision {v.revision}
                </option>
              ))}
          </select>
        </label>
        {reviews.length > 0 && (
          <label>
            Second camera grant for a paired team decision
            <select name="reviewB">
              <option value="">No second team grant</option>
              {reviews.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Version of
          <select name="previous">
            <option value="">New decision</option>
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.question} · v{v.version}
              </option>
            ))}
          </select>
        </label>
        <p>
          Enter seconds on the selected recording. For a team review, use seconds within the shared clip. The
          approach ends immediately before the cut.
        </p>
        {[
          ['start', 'Approach starts'],
          ['cut', 'Reveal starts'],
          ['end', 'Reveal ends'],
        ].map(([name, label]) => (
          <label key={name}>
            {label} (seconds)
            <input name={name} type="number" min="0" step=".001" required />
          </label>
        ))}
        <label>
          Assignment due time (optional, local time)
          <input name="due" type="datetime-local" />
        </label>
        <label>
          Decision question
          <input name="question" maxLength={240} required />
        </label>
        <label>
          Neutral choices, one per line
          <textarea name="options" rows="4" required />
        </label>
        <label>
          Optional coach rubric (one accepted choice per line)
          <textarea name="criterion" rows="2" maxLength={600} />
        </label>
        <label>
          What happened next?
          <textarea name="outcome" rows="3" maxLength={1500} required />
        </label>
        <label>
          <input type="checkbox" name="neutral" required /> I checked the approach and choices for outcome
          clues.
        </label>
        <button className="primary" disabled={busy}>
          {busy ? 'Preparing decision…' : 'Publish decision'}
        </button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
