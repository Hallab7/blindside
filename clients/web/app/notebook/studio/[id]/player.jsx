'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import PrivateFilm from '../../private-film';
import { useTabDraft } from '../../../../lib/use-tab-draft';
import DrawingHistory from './drawing-history';

export default function Player({ lesson, initial, checkpoint, apiBase = '/v1', notebook = false, account }) {
  const [reflected, setReflected] = useState(Boolean(lesson.reflection?.trim()));
  const draft = useTabDraft(
    notebook && lesson.attemptId
      ? 'blindside.reflection.' + account + '.' + lesson.id + '.' + lesson.attemptId
      : null,
  );
  const [savedReflection, setSavedReflection] = useState(lesson.reflection || '');
  const reflection = draft.fields.text ?? savedReflection;
  const [resume, setResume] = useState(checkpoint);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [angle, setAngle] = useState('A');
  const [layers, setLayers] = useState(initial),
    [points, setPoints] = useState([]),
    [drawing, setDrawing] = useState(false);
  const [time, setTime] = useState(0),
    [drawingMs, setDrawingMs] = useState(0);
  const [coordinates, setCoordinates] = useState([50, 50]);
  const video = useRef(null),
    receipt = useRef(null),
    switchPoint = useRef(null);
  const root = apiBase + '/lessons/' + lesson.id;
  async function write(url, data, done) {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(root + '/' + url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(account ? { 'X-Expected-Account': account } : {}),
        },
        body: JSON.stringify(data),
      });
      if (!response.ok)
        throw new Error(
          response.status === 409
            ? 'An earlier answer was saved. Reload to review it.'
            : 'Could not save. Check access and try again.',
        );
      done(await response.json());
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  if (lesson.response?.choice === 'Skip' && !lesson.outcome)
    return (
      <section className="card stack">
        <h2>Decision skipped</h2>
        <p>Your first response is saved.</p>
        <button disabled={busy} onClick={() => write('pass', {}, () => location.reload())}>
          Show me anyway · rehearsal
        </button>
        {message && <p role="status">{message}</p>}
      </section>
    );
  const phase = lesson.attemptId ? (angle === 'A' ? 'reveal' : 'opposite') : 'approach';
  function point(event) {
    const r = event.currentTarget.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (event.clientX - r.left) / r.width)),
      Math.max(0, Math.min(1, (event.clientY - r.top) / r.height)),
    ];
  }
  return (
    <div className="workspace-grid player-grid">
      <section className="stack">
        <div className="phase-line">
          <strong>
            {lesson.attemptId
              ? 'Replay the outcome'
              : lesson.author
                ? 'Author rehearsal'
                : 'Watch the approach'}
          </strong>
          <span>Version {lesson.version}</span>
        </div>
        <div className="decision-video" style={{ position: 'relative', lineHeight: 0 }}>
          <PrivateFilm
            key={phase}
            ref={video}
            aria-label={lesson.attemptId ? 'Outcome footage' : 'Approach footage'}
            controls
            playsInline
            style={{ width: '100%', height: 'auto' }}
            src={root + '/' + phase + '.mp4'}
            onLoadedMetadata={(e) => {
              if (switchPoint.current !== null) {
                e.currentTarget.currentTime = Math.min(e.currentTarget.duration, switchPoint.current);
                switchPoint.current = null;
              }
            }}
            onTimeUpdate={(e) => setTime(Math.round(e.target.currentTime * 1000))}
          />
          {lesson.attemptId && (
            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              role="img"
              aria-label="Frame drawing layer"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: drawing ? 'auto' : 'none',
                touchAction: 'none',
              }}
              onPointerDown={(e) => {
                if (!drawing) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setPoints([point(e)]);
              }}
              onPointerMove={(e) => {
                if (drawing && e.buttons === 1) {
                  const p = point(e);
                  setPoints((v) => (v.length < 512 ? [...v, p] : v));
                }
              }}
            >
              {[
                ...layers.filter((l) => l.angle === angle && Math.abs(l.timeMs - time) < 50),
                { id: 'draft', points },
              ].map((l) => (
                <polyline
                  key={l.id}
                  points={l.points.map(([x, y]) => [x * 1000, y * 1000].join(',')).join(' ')}
                  fill="none"
                  stroke="#f7c93e"
                  strokeWidth="4"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
          )}
        </div>
        {lesson.paired && (
          <button
            onClick={() => {
              switchPoint.current = video.current.currentTime;
              setAngle(angle === 'A' ? 'B' : 'A');
              setPoints([]);
              setDrawing(false);
            }}
          >
            Switch angle
          </button>
        )}
        {lesson.attemptId && (
          <>
            <button
              onClick={() => {
                video.current.pause();
                setDrawingMs(Math.round(video.current.currentTime * 1000));
                setDrawing(!drawing);
                setPoints([]);
              }}
            >
              {drawing ? 'Cancel drawing' : 'Draw on this frame'}
            </button>
            {drawing && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  write(
                    'drawings',
                    {
                      id: crypto.randomUUID(),
                      angle,
                      timeMs: drawingMs,
                      points,
                      note: new FormData(e.currentTarget).get('note'),
                    },
                    (saved) => {
                      setLayers(saved);
                      setPoints([]);
                      setDrawing(false);
                    },
                  );
                }}
              >
                <details>
                  <summary>Place points with the keyboard</summary>
                  <fieldset>
                    <legend>Position in frame</legend>
                    {['Horizontal', 'Vertical'].map((name, i) => (
                      <label key={name}>
                        {name} percent
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={coordinates[i]}
                          onChange={(e) =>
                            setCoordinates((old) => old.map((value, j) => (i === j ? e.target.value : value)))
                          }
                        />
                      </label>
                    ))}
                    <button
                      type="button"
                      disabled={
                        points.length >= 512 ||
                        coordinates.some(
                          (n) => n === '' || !Number.isFinite(Number(n)) || Number(n) < 0 || Number(n) > 100,
                        )
                      }
                      onClick={() => setPoints((old) => [...old, coordinates.map((n) => Number(n) / 100)])}
                    >
                      Add point
                    </button>
                    <button
                      type="button"
                      disabled={!points.length}
                      onClick={() => setPoints((old) => old.slice(0, -1))}
                    >
                      Undo last point
                    </button>
                    <span role="status">{points.length} points</span>
                  </fieldset>
                </details>
                <label>
                  Drawing description
                  <input name="note" maxLength={300} />
                </label>
                <button disabled={busy || points.length < 2}>Save frame drawing</button>
              </form>
            )}
            <ul>
              {layers
                .filter((l) => l.angle === angle)
                .map((l) => (
                  <li key={l.id}>
                    <button
                      onClick={() => {
                        video.current.pause();
                        video.current.currentTime = l.timeMs / 1000;
                      }}
                    >
                      {l.timeMs / 1000}s · {l.note || 'Drawing'}
                    </button>
                    <DrawingHistory layer={l} root={root} onSave={setLayers} />
                  </li>
                ))}
            </ul>
          </>
        )}
        {angle === 'A' && (
          <div className="row">
            <button
              onClick={() => {
                video.current.currentTime = resume.positionMs / 1000;
              }}
            >
              Resume at {(resume.positionMs / 1000).toFixed(1)} s
            </button>
            <button
              disabled={busy}
              onClick={() =>
                write(
                  'checkpoint',
                  {
                    operationId: crypto.randomUUID(),
                    revision: resume.revision,
                    phase: lesson.outcome ? 'reveal' : 'approach',
                    positionMs: time,
                  },
                  (r) => {
                    setResume(r);
                    setMessage('Playhead saved for another device.');
                  },
                )
              }
            >
              Save playhead
            </button>
          </div>
        )}
      </section>
      <section className="card stack">
        {lesson.attemptId ? (
          <>
            <h2>Your first response</h2>
            <p>
              {lesson.response.choice} · confidence {lesson.response.confidence}/5
            </p>
            <p>{lesson.response.reason}</p>
            <h2>What happened</h2>
            <p>{lesson.outcome}</p>
            <form
              id="reflection"
              onSubmit={(e) => {
                e.preventDefault();
                write('reflection', { text: reflection }, () => {
                  setSavedReflection(reflection);
                  draft.clear();
                  setReflected(true);
                  setMessage('Reflection saved.');
                });
              }}
            >
              <label>
                Your reflection
                <textarea
                  name="text"
                  disabled={busy || !draft.ready}
                  value={reflection}
                  onChange={(e) => {
                    draft.update('text', e.target.value);
                    setMessage('');
                  }}
                  maxLength={2400}
                  required
                />
              </label>
              <p role="status" className="draft-status">
                {draft.notice}
              </p>
              <button disabled={busy || !ready || !draft.ready}>Save reflection</button>
            </form>
            {reflected && notebook && (
              <Link className="primary" href={'/notebook/practice?lesson=' + lesson.id + '#new-cue'}>
                Take a cue to training
              </Link>
            )}
            {lesson.author && (
              <>
                <a href={root + '/export'} download>
                  Export my permitted lesson
                </a>
                <a href={'/offline/index.html?lesson=' + lesson.id}>Prepare an offline rehearsal</a>
              </>
            )}
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              receipt.current ||= crypto.randomUUID();
              write(
                'answer',
                {
                  id: receipt.current,
                  choice: fields.get('choice'),
                  reason: fields.get('reason'),
                  confidence: Number(fields.get('confidence')),
                },
                () => location.reload(),
              );
            }}
          >
            <h2>Your decision</h2>
            <fieldset className="choice-list">
              <legend>What would you do?</legend>
              {[...lesson.options, 'Unsure', 'Skip'].map((choice) => (
                <label key={choice}>
                  <input type="radio" name="choice" value={choice} required />
                  {choice}
                </label>
              ))}
            </fieldset>
            <label>
              Confidence (0–5)
              <input type="number" name="confidence" min="0" max="5" defaultValue="3" required />
            </label>
            <label>
              What did you see? (optional)
              <textarea name="reason" maxLength={1600} />
            </label>
            <button className="primary" disabled={busy || !ready}>
              Commit first response
            </button>
          </form>
        )}
        <p role="status">{message}</p>
      </section>
    </div>
  );
}
