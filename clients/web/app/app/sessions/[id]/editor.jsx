'use client';
import { useRef, useState } from 'react';
import Invite from './invite';
import ReviewQuality from './review-quality';

export default function Editor({ session }) {
  const [title, setTitle] = useState(session.draft.title);
  const [file, setFile] = useState(null);
  const [source, setSource] = useState(session.sources[0]?.id || '');
  const [grant, setGrant] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const uploadId = useRef(null);
  const editId = useRef(null);
  const video = useRef(null);
  const noteCommand = useRef(null);
  const notes = session.draft.playbackNotes ?? [];
  function mark() {
    if (!video.current || !Number.isFinite(video.current.currentTime)) return;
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
            playbackUs: Math.round(video.current.currentTime * 1000000),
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
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="workspace-grid">
      <section className="stack">
        <h2>Footage</h2>
        {source && <ReviewQuality key={source} source={source} />}
        {source ? (
          <>
            <video
              ref={video}
              key={source}
              className="session-film"
              controls
              playsInline
              preload="metadata"
              aria-label="Private session recording"
              src={'/v1/sources/' + source}
              onLoadedMetadata={() => {
                const last = notes.filter((note) => note.sourceId === source).at(-1);
                if (last) video.current.currentTime = last.playbackUs / 1000000;
              }}
            />
            <button className="secondary" disabled={busy} onClick={mark}>
              Mark this moment
            </button>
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
                    </li>
                  ))}
              </ul>
            )}
            {session.sources.length > 1 && (
              <label>
                Recording
                <select value={source} onChange={(e) => setSource(e.target.value)}>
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
      <section className="card stack">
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
            <input type="checkbox" checked={grant} onChange={(e) => setGrant(e.target.checked)} />I have
            permission to store and review this footage privately.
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
      <Invite sessionId={session.id} />
    </div>
  );
}
