'use client';
import { useEffect, useRef, useState } from 'react';
import { useTabDraft } from '../../../../lib/use-tab-draft';
import { decisionErrors } from '../../../../lib/decision-fields';
import Link from 'next/link';
import PrivateFilm from '../../private-film';

export default function Author(props) {
  const { owner, session, marked } = props;
  const prefix = 'blindside.author.' + owner + '.' + session.id;
  const selection = useTabDraft(prefix + '.selection');
  const sourceId =
    marked?.sourceId ||
    session.sources.find((s) => s.id === selection.fields.source)?.id ||
    session.sources[0]?.id;
  if (!sourceId || !selection.ready) return null;
  const editor = (
    <AuthorForm
      {...props}
      key={sourceId + ':' + (marked?.id || 'full')}
      sourceId={sourceId}
      changeSource={(id) => selection.update('source', id)}
      draftKey={prefix + '.' + sourceId + '.' + (marked?.id || 'full')}
    />
  );
  return marked ? (
    editor
  ) : (
    <details>
      <summary>Author a decision</summary>
      {editor}
    </details>
  );
}

function AuthorForm({ session, maps, reviews, versions, marked, owner, sourceId, changeSource, draftKey }) {
  const draft = useTabDraft(draftKey);
  const [errors, setErrors] = useState({});
  function field(name, fallback = '') {
    return {
      name,
      value: draft.fields[name] ?? fallback,
      disabled: !draft.ready || busy,
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? 'issue-' + name : undefined,
      onChange: (e) => {
        draft.update(name, e.target.value);
        setErrors({});
        setMessage('');
      },
    };
  }
  function invalid(event) {
    const input = event.target;
    if (!input.name) return;
    setErrors((previous) => ({ ...previous, [input.name]: input.validationMessage }));
  }
  function issue(name) {
    return (
      errors[name] && (
        <span className="field-error" id={'issue-' + name}>
          {errors[name]}
        </span>
      )
    );
  }

  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const [duration, setDuration] = useState(null);
  const preview = useRef(null);

  useEffect(() => {
    if (Number.isFinite(preview.current?.duration)) setDuration(Math.floor(preview.current.duration * 1000));
  }, [marked?.id]);
  if (!session.sources.length) return null;
  async function save(event) {
    event.preventDefault();
    if (busy || !draft.ready) return;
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
    const issues = decisionErrors(input);
    setErrors(issues);
    setMessage('');
    const first = Object.keys(issues)[0];
    if (first) {
      event.currentTarget.elements.namedItem(first)?.focus();
      return;
    }
    const key = JSON.stringify(input);
    const receipt =
      draft.fields.publication?.key === key ? draft.fields.publication : { key, id: crypto.randomUUID() };
    draft.update('publication', receipt);
    setBusy(true);
    try {
      const response = await fetch('/v1/lessons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Expected-Account': owner },
        body: JSON.stringify({ ...input, id: receipt.id }),
      });
      if (!response.ok) {
        const reason = {
          401: 'Sign in again to publish this decision.',
          404: 'The recording or a selected grant is no longer available. Reopen the session and check its audience.',
          409: 'The session or alignment changed. Review the latest version before publishing.',
          400: 'Check the selected clip range, grants and alignment before publishing.',
          422: 'This clip range could not be prepared. Adjust the range or try another recording.',
        };
        throw new Error(
          reason[response.status] || 'Publication did not finish. Retry when the connection returns.',
        );
      }
      const { id } = await response.json();
      draft.clear();
      location.assign('/notebook/studio/' + id);
    } catch (error) {
      setMessage(
        error instanceof TypeError
          ? 'Could not reach the service. Check the connection and retry publishing.'
          : error.message,
      );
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
        <form onInvalid={invalid} onSubmit={save}>
          <input type="hidden" name="source" value={source.id} />
          <input type="hidden" name="criterion" value="" />
          <input type="hidden" name="cut" value={cut} />
          <label>
            Decision question
            <input
              {...field('question')}
              maxLength={240}
              required
              placeholder="What would you do as the ball arrives?"
            />
            {issue('question')}
          </label>
          <label>
            Neutral choices, one per line
            <textarea {...field('options')} rows={3} required />
            {issue('options')}
          </label>
          <label>
            What happened next?
            <textarea {...field('outcome')} maxLength={1500} required />
            {issue('outcome')}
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
                  {...field('start', Math.max(0, cutMs - 4000) / 1000)}
                  type="number"
                  min={0}
                  max={(cutMs - 1) / 1000}
                  step=".001"
                  required
                />
                {issue('start')}
              </label>
              <label>
                Reveal ends (seconds)
                <input
                  {...field('end', Math.min(duration, cutMs + 4000) / 1000)}
                  type="number"
                  min={(cutMs + 1) / 1000}
                  max={duration / 1000}
                  step=".001"
                  required
                />
                {issue('end')}
              </label>
            </div>
          )}
          <p className="meta">
            {duration === null
              ? 'Reading clip duration…'
              : valid
                ? 'The reveal starts at your marked decision point.'
                : 'Mark a point with footage on both sides to create the approach and reveal.'}{' '}
            <Link href={'/notebook/sessions/' + session.id + '?source=' + source.id + '#decision-point'}>
              Choose another point
            </Link>
          </p>
          <label className="check">
            <input type="checkbox" name="neutral" required />I checked the approach and choices for outcome
            clues.
          </label>
          <p className="draft-status" role="status">
            {draft.notice}
          </p>
          <button className="primary" disabled={!draft.ready || busy || !valid}>
            {busy ? 'Preparing decision…' : 'Publish and rehearse'}
          </button>
          {message && <p role="alert">{message}</p>}
        </form>
      </section>
    );
  }
  return (
    <form className="card stack" onInvalid={invalid} onSubmit={save}>
      <label>
        Approach recording
        <select
          name="source"
          disabled={busy || !draft.ready}
          value={sourceId}
          onChange={(e) => changeSource(e.target.value)}
        >
          {session.sources.map((s, i) => (
            <option key={s.id} value={s.id}>
              Recording {i + 1}
            </option>
          ))}
        </select>
      </label>
      <label>
        Audience
        <select {...field('review')}>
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
        <select {...field('map')}>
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
          <select {...field('reviewB')}>
            <option value="">No second team grant</option>
            {reviews.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
          {issue('reviewB')}
        </label>
      )}
      <label>
        Version of
        <select {...field('previous')}>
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
          <input {...field(name)} type="number" min="0" step=".001" required />
          {issue(name)}
        </label>
      ))}
      <label>
        Assignment due time (optional, local time)
        <input {...field('due')} type="datetime-local" />
      </label>
      <label>
        Decision question
        <input {...field('question')} maxLength={240} required />
        {issue('question')}
      </label>
      <label>
        Neutral choices, one per line
        <textarea {...field('options')} rows="4" required />
        {issue('options')}
      </label>
      <label>
        Optional coach rubric (one accepted choice per line)
        <textarea {...field('criterion')} rows="2" maxLength={600} />
        {issue('criterion')}
      </label>
      <label>
        What happened next?
        <textarea {...field('outcome')} rows="3" maxLength={1500} required />
        {issue('outcome')}
      </label>
      <label>
        <input type="checkbox" name="neutral" required /> I checked the approach and choices for outcome
        clues.
      </label>
      <p className="draft-status" role="status">
        {draft.notice}
      </p>
      <button className="primary" disabled={!draft.ready || busy}>
        {busy ? 'Preparing decision…' : 'Publish decision'}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
