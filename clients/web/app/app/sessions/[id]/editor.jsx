'use client';
import { useEffect, useRef, useState } from 'react';
import PrivateFilm from '../../private-film';
import Link from 'next/link';
import { frameAt } from '../../../../lib/frame-step';
import ReviewQuality from './review-quality';

export default function Editor({ session, initialSource }) {
  const [title, setTitle] = useState(session.draft.title);
  const [file, setFile] = useState(null);
  const notes = session.draft.playbackNotes ?? [];
  const [source, setSource] = useState(
    initialSource || notes.at(-1)?.sourceId || session.sources[0]?.id || '',
  );
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [grant, setGrant] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const fieldsDisabled = !ready || busy;
  const [message, setMessage] = useState('');
  const uploadId = useRef(null);
  const editId = useRef(null);
  const video = useRef(null);
  const [frames, setFrames] = useState([]);
  const selectedFrame = frameAt(frames, position);
  const markedTime = frames.length ? frames[selectedFrame] : position;
  function stepFrame(dir) {
    const player = video.current;
    if (!player || !frames.length || !Number.isFinite(player.duration)) return;
    player.pause();
    const next = Math.max(0, Math.min(frames.length - 1, frameAt(frames, player.currentTime) + dir));
    // Seek just inside the frame to avoid landing before it after media-clock rounding.
    const span = (frames[next + 1] ?? player.duration) - frames[next];
    player.currentTime = frames[next] + Math.max(0, Math.min(0.0005, span / 2));
    setPosition(player.currentTime);
  }
  useEffect(() => {
    if (Number.isFinite(video.current?.duration)) {
      setDuration(video.current.duration);
      const note = notes.filter((n) => n.sourceId === source).at(-1);
      if (note && video.current.paused && video.current.currentTime === 0)
        video.current.currentTime = note.playbackUs / 1000000;
      setPosition(video.current.currentTime);
    }
  }, [source]);
  function transport(e) {
    const player = video.current;
    if (!player || e.altKey || e.ctrlKey || e.metaKey || !Number.isFinite(player.duration)) return;
    if (e.key === ' ') {
      e.preventDefault();
      if (player.paused) player.play().catch(() => {});
      else player.pause();
    }
    if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      if (!busy) mark();
    }
    if (e.key === 'Escape') {
      player.pause();
      player.blur();
    }
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    player.pause();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    if (!e.shiftKey && frames.length) stepFrame(dir);
    else player.currentTime = Math.max(0, Math.min(player.duration, player.currentTime + dir));
  }
  const noteCommand = useRef(null);
  function mark() {
    if (!video.current || !Number.isFinite(video.current.currentTime)) return;
    video.current.pause();
    const seconds = frames.length
      ? frames[frameAt(frames, video.current.currentTime)]
      : video.current.currentTime;
    if (
      noteCommand.current?.draft.playbackNotes.at(-1)?.playbackUs !== Math.round(seconds * 1000000) ||
      noteCommand.current?.draft.playbackNotes.at(-1)?.sourceId !== source
    )
      noteCommand.current = null;
    noteCommand.current ||= {
      schemaVersion: 1,
      operationId: crypto.randomUUID(),
      baseRevision: session.revision,
      draft: {
        ...session.draft,
        playbackNotes: [
          ...notes,
          {
            id: crypto.randomUUID(),
            sourceId: source,
            playbackUs: Math.round(seconds * 1000000),
            text: 'Review this moment',
          },
        ],
      },
    };
    change(() =>
      fetch('/v1/sessions/' + session.id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(noteCommand.current),
      }),
    );
  }
  async function change(fn) {
    setBusy(true);
    setMessage('');
    try {
      const response = await fn();
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok)
        throw new Error(
          response.status === 409
            ? 'This session changed on another device. Reload to review its latest version.'
            : 'Saving failed. Check the file and connection, then retry.',
        );
      window.location.reload();
    } catch (error) {
      setMessage(error.message);
      setBusy(false);
    }
  }
  const uploadPanel = (
    <section className="card stack upload-panel">
      <h2>Add a recording</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!file || !grant) return;
          change(() =>
            fetch('/v1/sessions/' + session.id + '/sources', {
              method: 'POST',
              headers: {
                'Content-Type': file.type,
                'Idempotency-Key': uploadId.current,
                'X-Footage-Grant': 'private-owner',
              },
              body: file,
            }),
          );
        }}
      >
        <label>
          Video file
          <input
            disabled={fieldsDisabled}
            type="file"
            accept="video/mp4,video/webm"
            required
            onChange={(e) => {
              setFile(e.target.files[0]);
              uploadId.current = crypto.randomUUID();
            }}
          />
        </label>
        <p className="meta">MP4 or WebM, up to 32 MiB in this build.</p>
        <label className="check">
          <input
            type="checkbox"
            disabled={fieldsDisabled}
            checked={grant}
            onChange={(e) => setGrant(e.target.checked)}
          />
          I have permission to store and review this footage privately.
        </label>
        <button className="primary" disabled={busy || !file || !grant || file.size > 32 * 1024 * 1024}>
          {busy ? 'Saving…' : 'Add private clip'}
        </button>
      </form>
      {message && (
        <p className="error" role="alert">
          {message}
        </p>
      )}
    </section>
  );
  return (
    <div className="workspace-grid session-editor">
      {!source && uploadPanel}
      <section className="stack">
        <h2 id="decision-point">{source ? 'Mark the decision point' : 'Footage'}</h2>
        {source && (
          <p className="muted">Pause just before the action you want to review, then mark the moment.</p>
        )}
        {source ? (
          <>
            <PrivateFilm
              ref={video}
              tabIndex={0}
              onKeyDown={transport}
              aria-describedby="transport-help"
              key={source}
              className="session-film"
              controls
              playsInline
              preload="metadata"
              aria-label="Private session recording"
              src={
                '/v1/sources/' +
                source +
                '/recording.' +
                (session.sources.find((s) => s.id === source)?.contentType === 'video/webm' ? 'webm' : 'mp4')
              }
              onSeeked={(e) => setPosition(e.currentTarget.currentTime)}
              onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
              onLoadedMetadata={() => {
                setDuration(video.current.duration);
                const last = notes.filter((note) => note.sourceId === source).at(-1);
                if (last) video.current.currentTime = last.playbackUs / 1000000;
              }}
            />
            <div className="frame-transport">
              <output aria-label="Selected timestamp" aria-live="off">
                {markedTime.toFixed(3)} s
              </output>
              <div className="frame-buttons">
                <button
                  type="button"
                  disabled={!duration || !frames.length || selectedFrame === 0}
                  onClick={() => stepFrame(-1)}
                >
                  Previous frame
                </button>
                <button
                  type="button"
                  disabled={!duration || selectedFrame >= frames.length - 1}
                  onClick={() => stepFrame(1)}
                >
                  Next frame
                </button>
                <button className="primary" disabled={fieldsDisabled || !duration} onClick={mark}>
                  Mark this moment
                </button>
              </div>
            </div>
            <ReviewQuality
              key={source}
              source={source}
              smallClip={session.sources.find((s) => s.id === source)?.byteCount <= 32 * 1024 * 1024}
              onFrames={setFrames}
            />
            <details id="transport-help">
              <summary>Keyboard playback</summary>
              <p>
                Focus the recording. Space plays or pauses, M marks the moment and Escape pauses. Arrows seek
                one second. With a prepared frame index, arrows step through source frames and Shift + arrow
                seeks one second.
              </p>
            </details>
            {notes.length > 0 && (
              <ul className="list">
                {notes
                  .filter((n) => n.sourceId === source)
                  .map((n) => (
                    <li key={n.id}>
                      <button
                        className="text-btn"
                        onClick={() => {
                          video.current.currentTime = n.playbackUs / 1000000;
                        }}
                      >
                        {(n.playbackUs / 1000000).toFixed(2)}s · {n.text}
                      </button>
                      <Link href={'/app/sessions/' + session.id + '?moment=' + n.id + '#decision-builder'}>
                        Write the question
                      </Link>
                    </li>
                  ))}
              </ul>
            )}
            {session.sources.length > 1 && (
              <label>
                Recording
                <select
                  value={source}
                  onChange={(e) => {
                    setFrames([]);
                    setPosition(0);
                    setDuration(0);
                    setSource(e.target.value);
                  }}
                >
                  {session.sources.map((item, i) => (
                    <option key={item.id} value={item.id}>
                      Recording {i + 1}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        ) : (
          <p className="muted">Add a private recording to start reviewing this session.</p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            editId.current ||= crypto.randomUUID();
            change(() =>
              fetch('/v1/sessions/' + session.id, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  schemaVersion: 1,
                  operationId: editId.current,
                  baseRevision: session.revision,
                  draft: { ...session.draft, title: title.trim() },
                }),
              }),
            );
          }}
        >
          <label>
            Session title
            <input
              disabled={fieldsDisabled}
              maxLength={160}
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                editId.current = null;
              }}
            />
          </label>
          <button className="secondary" disabled={busy || !title.trim() || title === session.draft.title}>
            Save title
          </button>
        </form>
      </section>
      {source && uploadPanel}
    </div>
  );
}
