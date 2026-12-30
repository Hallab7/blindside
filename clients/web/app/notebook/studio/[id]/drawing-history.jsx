'use client';
import { useState } from 'react';

export default function DrawingHistory({ layer, root, onSave }) {
  const [history, setHistory] = useState([]);
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true);
    setMessage('');
    try {
      const result = await fetch(root + '/drawings/' + layer.id, { cache: 'no-store' });
      if (!result.ok) throw new Error('Could not open this drawing.');
      const versions = await result.json();
      setHistory(versions);
      setDraft({ ...versions[0], revision: versions[0].revision });
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function save(copy) {
    setBusy(true);
    setMessage('');
    try {
      const body = {
        ...layer,
        ...draft,
        id: copy ? crypto.randomUUID() : layer.id,
        revision: copy ? 0 : draft.revision,
      };
      const result = await fetch(root + '/drawings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!result.ok)
        throw new Error(
          result.status === 409
            ? 'This drawing changed on another device. Save your edit as a copy or reopen the latest version.'
            : 'Could not save this drawing.',
        );
      onSave(await result.json());
      setDraft(null);
      setMessage(copy ? 'Copy saved.' : 'Drawing updated.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <button disabled={busy} onClick={open}>
        Edit drawing or view history
      </button>
      {draft && (
        <>
          <label>
            Drawing revision
            <select
              value={
                history.find((entry) => entry.points === draft.points)?.revision ?? history[0].revision
              }
              onChange={(event) => {
                const old = history.find((entry) => entry.revision === Number(event.target.value));
                setDraft({ ...old, revision: history[0].revision });
              }}
            >
              {history.map((entry) => (
                <option key={entry.revision} value={entry.revision}>
                  Revision {entry.revision}
                </option>
              ))}
            </select>
          </label>
          <label>
            Frame note
            <input
              maxLength={300}
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
            />
          </label>
          <div className="row">
            <button disabled={busy} onClick={() => save(false)}>
              Save revision
            </button>
            <button disabled={busy} onClick={() => save(true)}>
              Save as copy
            </button>
            <button onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
