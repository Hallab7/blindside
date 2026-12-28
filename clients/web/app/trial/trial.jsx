'use client';
import { useEffect, useState } from 'react';
import Player from '../app/studio/[id]/player';
export default function Trial() {
  const [available, setAvailable] = useState(null),
    [lesson, setLesson] = useState(null),
    [layers, setLayers] = useState([]),
    [point, setPoint] = useState(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  async function loadTrial(method) {
    setBusy(true);
    try {
      const r = await fetch('/v1/trial', { method, cache: 'no-store' });
      if (!r.ok) {
        setAvailable(false);
        return;
      }
      const data = await r.json();
      setAvailable(data.available !== false);
      if (!data.lesson) return;
      const root = '/v1/lessons/' + data.lesson;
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
        <p>The exercise is available on the isolated reviewer service.</p>
      ) : (
        <>
          <p>
            Two illustrated cameras show the same six seconds of play. Watch the approach, choose a pass
            and then compare angles. This exercise uses generated footage.
          </p>
          {lesson && (
            <section className="stack">
              <h2>{lesson.question}</h2>
              <Player
                key={lesson.id + ':' + String(lesson.attemptId)}
                lesson={lesson}
                initial={layers}
                checkpoint={point}
              />
            </section>
          )}
          {available && (
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setLesson(null);
                await loadTrial('POST');
              }}
            >
              {lesson ? 'Reset reviewer exercise' : 'Start reviewer exercise'}
            </button>
          )}
        </>
      )}
      <p role="status">{message}</p>
    </>
  );
}
