'use client';
import { useEffect, useRef, useState } from 'react';
import { appendPart, discardTake, saveTake, takeFile, takesFor } from '../../../../lib/local-recordings';
import { uploadOriginal } from '../../../../lib/uploads';

export default function Recorder({ sessionId, owner }) {
  const workspace = owner + '/' + sessionId;
  const [takes, setTakes] = useState([]);
  const [live, setLive] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const camera = useRef(null),
    preview = useRef(null),
    stream = useRef(null),
    active = useRef(true);
  const load = () =>
    takesFor(workspace)
      .then((rows) => {
        if (active.current) setTakes(rows);
      })
      .catch(() => setMessage('Local camera storage is unavailable.'));
  function stop() {
    if (camera.current?.state === 'recording') camera.current.stop();
    stream.current?.getTracks().forEach((track) => track.stop());
  }
  useEffect(() => {
    active.current = true;
    load();
    const hidden = () => {
      if (document.hidden) stop();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      active.current = false;
      stop();
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [workspace]);
  async function start(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const sound = new FormData(event.currentTarget).has('sound');
    try {
      const space = await navigator.storage?.estimate?.();
      if (space?.quota - space?.usage < 16 * 1024 * 1024)
        throw new Error('Free local storage before starting a recording.');
      let media = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      stream.current = media;
      if (sound)
        try {
          const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
          mic.getAudioTracks().forEach((track) => media.addTrack(track));
        } catch {
          setMessage('Microphone unavailable. Recording silently.');
        }
      const recorder = new MediaRecorder(media);
      const take = { id: crypto.randomUUID(), workspace, started: Date.now(), type: recorder.mimeType };
      await saveTake(take);
      let ordinal = 0,
        writes = Promise.resolve();
      recorder.ondataavailable = (event) => {
        if (event.data.size) {
          const part = ordinal++;
          writes = writes
            .then(() => appendPart(take.id, part, event.data))
            .catch(() => {
              stop();
              setMessage('Storage interrupted capture. Earlier saved fragments are available below.');
            });
        }
      };
      recorder.onstop = async () => {
        await writes;
        media.getTracks().forEach((track) => track.stop());
        if (active.current) {
          setLive(false);
          await load();
        }
      };
      recorder.onerror = () => {
        stop();
        setMessage('Camera interrupted. Review the saved segment.');
      };
      media.getVideoTracks()[0].onended = stop;
      camera.current = recorder;
      preview.current.srcObject = media;
      recorder.start(5000);
      setLive(true);
    } catch (error) {
      stop();
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function importTake(take) {
    setBusy(true);
    try {
      const file = await takeFile(take);
      await uploadOriginal({
        file,
        sessionId,
        owner,
        signal: new AbortController().signal,
        onProgress: (n, total) => setMessage('Uploading ' + Math.round((100 * n) / total) + '%'),
      });
      await discardTake(take.id);
      location.reload();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Record a training segment</summary>
      <div className="card stack">
        <video ref={preview} muted playsInline autoPlay hidden={!live} />
        {live ? (
          <button onClick={stop}>Stop and save segment</button>
        ) : (
          <form onSubmit={start}>
            <label>
              <input type="checkbox" required /> I have permission to film and privately review this
              session.
            </label>
            <label>
              <input type="checkbox" name="sound" /> Request microphone
            </label>
            <button disabled={busy}>Start camera</button>
          </form>
        )}
        {!live &&
          takes.map((take) => (
            <div key={take.id}>
              <p>Local segment · {new Date(take.started).toLocaleString()}</p>
              <button disabled={busy} onClick={() => importTake(take)}>
                Import saved segment
              </button>
              <button
                disabled={busy}
                onClick={async () => {
                  if (confirm('Discard this local recording?')) {
                    await discardTake(take.id);
                    load();
                  }
                }}
              >
                Discard
              </button>
            </div>
          ))}
        <p role="status">{message}</p>
      </div>
    </details>
  );
}
