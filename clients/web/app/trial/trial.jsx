'use client';
import { useEffect, useState } from 'react';
import { Clapperboard, RotateCcw } from 'lucide-react';
import Player from '../notebook/studio/[id]/player';
export default function Trial({ apiBase }) {
  const [available, setAvailable] = useState(null),
    [lesson, setLesson] = useState(null),
    [layers, setLayers] = useState([]),
    [point, setPoint] = useState(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  async function loadTrial(method) {
    setMessage('');
    setBusy(true);
    try {
      const r = await fetch(apiBase + '/trial', { method, cache: 'no-store' });
      if (!r.ok) {
        if (r.status !== 404) throw new Error();
        setAvailable(false);
        return;
      }
      const data = await r.json();
      setAvailable(data.available !== false);
      if (!data.lesson) return;
      const root = apiBase + '/lessons/' + data.lesson;
      const read = async (path) => {
        const response = await fetch(path);
        if (!response.ok) throw new Error();
        return response.json();
      };
      const detail = await read(root);
      setLayers(detail.outcome ? await read(root + '/drawings') : []);
      setPoint(await read(root + '/checkpoint'));
      setLesson(detail);
    } catch {
      setMessage('The exercise could not load. Reopen it or start a fresh trial.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    loadTrial('GET');
  }, []);
  return (
    <>
      {available === false ? (
        <p className="notice">
          This server has no sample exercise. <a href="/notebook">Open your notebook</a> to practice with your
          footage.
        </p>
      ) : (
        <>
          {!lesson && available && (
            <div className="trial-intro">
              <Clapperboard size={32} />
              <div>
                <h2>Make the call</h2>
                <p>
                  Watch the run-up, choose your next move, then replay the outcome. You can try this exercise
                  without signing in.
                </p>
              </div>
            </div>
          )}
          {busy && !lesson && <p role="status">Loading the exercise…</p>}
          {lesson && (
            <section className="stack">
              <h2>{lesson.question}</h2>
              <Player
                key={lesson.id + ':' + String(lesson.attemptId)}
                lesson={lesson}
                apiBase={apiBase}
                initial={layers}
                checkpoint={point}
              />
            </section>
          )}
          {available && (
            <button
              className={lesson ? 'secondary reset-trial' : 'primary'}
              disabled={busy}
              onClick={async () => {
                setLesson(null);
                await loadTrial('POST');
              }}
            >
              {lesson && <RotateCcw size={16} />}
              {lesson ? 'Reset exercise' : 'Start exercise'}
            </button>
          )}
        </>
      )}
      {message && (
        <div role="alert">
          {message}{' '}
          <button type="button" disabled={busy} onClick={() => loadTrial('GET')}>
            Retry
          </button>
        </div>
      )}
    </>
  );
}
