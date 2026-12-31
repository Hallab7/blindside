'use client';
import { sendAttachment } from '../../lib/send-attachment';
import { useRef, useState } from 'react';

export default function PartnerActions({ access, lesson, session }) {
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [draft, setDraft] = useState('');
  const operation = useRef(null);
  const visible = session
    ? access.box
    : lesson?.outcome && (access.deepgram || (lesson.author && access.boxUpload));
  if (!visible) return null;
  async function request(url, options) {
    const response = await sendAttachment('/v1/partners/' + url, options);
    if (!response.ok)
      throw new Error(
        response.status === 413
          ? 'This file exceeds the connector limit. Use direct transfer.'
          : 'The provider could not complete the request.',
      );
    return response.json();
  }
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget),
      action = form.get('action');
    const file = form.get('audio');
    const key = [
      session || lesson?.id,
      action,
      form.get('fileId'),
      file?.name,
      file?.size,
      form.get('language'),
    ].join('|');
    if (operation.current?.key !== key) operation.current = { key, id: crypto.randomUUID() };
    const id = operation.current.id;
    const json = (input) => ({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operationId: id, consent: true, ...input }),
    });
    setBusy(true);
    try {
      if (action === 'import') {
        let result;
        do {
          result = await request('box/import', json({ sessionId: session, fileId: form.get('fileId') }));
          if (!result.sourceId)
            setMessage('Imported ' + result.parts + ' of ' + result.count + ' parts.');
        } while (!result.sourceId);
        location.reload();
      } else if (action === 'export') {
        const r = await request('box/export', json({ lessonId: lesson.id }));
        setMessage(
          r.result
            ? 'Saved Box file ' + r.result.fileId
            : 'Delivery ' + r.state + '. Verify the destination before retrying.',
        );
      } else {
        const r = await request('voice', {
          method: 'POST',
          headers: {
            'Content-Type': file.type,
            'X-Operation': id,
            'X-Lesson': lesson.id,
            'X-Language': form.get('language'),
            'X-Consent': 'yes',
          },
          body: file,
        });
        if (r.result) {
          setDraft(r.result.transcript);
          setMessage('Review your transcript before saving.');
        } else
          setMessage('Transcription ' + r.state + '. Your original file is available on this device.');
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="card">
      <summary>Connected services</summary>
      {session && (
        <form onSubmit={submit}>
          <input type="hidden" name="action" value="import" />
          <label>
            Approved Box file ID
            <input name="fileId" pattern="[0-9]+" required />
          </label>
          <label>
            <input type="checkbox" required />
            Import this version for private training.
          </label>
          <button disabled={busy}>Import from Box</button>
        </form>
      )}
      {lesson?.author && access.boxUpload && (
        <form onSubmit={submit}>
          <input type="hidden" name="action" value="export" />
          <label>
            <input type="checkbox" required />
            Send my lesson package to my authorized Box folder.
          </label>
          <button disabled={busy}>Export to Box</button>
        </form>
      )}
      {lesson && access.deepgram && (
        <form onSubmit={submit}>
          <input type="hidden" name="action" value="voice" />
          <label>
            Private voice note (up to 90 seconds)
            <input name="audio" type="file" capture="user" accept="audio/*" required />
          </label>
          <label>
            Spoken language
            <select name="language">
              {['en', 'es', 'fr', 'de', 'pt', 'it'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" required />
            Send this recording to Deepgram for transcription.
          </label>
          <button disabled={busy}>Transcribe selected note</button>
        </form>
      )}
      {draft && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const response = await fetch('/v1/lessons/' + lesson.id + '/reflection', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ text: draft }),
            });
            setMessage(response.ok ? 'Corrected reflection saved.' : 'Correction could not be saved.');
          }}
        >
          <label>
            Correct transcript
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} required />
          </label>
          <button>Save as reflection</button>
        </form>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
