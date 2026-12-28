'use client';
import { useRef, useState } from 'react';

export default function Invite({ sessionId }) {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(null);
  async function issue(event) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('recipient');
    if (!pending.current || pending.current.email !== email)
      pending.current = { email, operationId: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/v1/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...pending.current, sessionId }),
      });
      if (!response.ok) throw new Error('Could not create an invitation. Refresh your session and retry.');
      const { id } = await response.json();
      setLink(location.origin + '/join#' + id);
      pending.current = null;
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Invite a contributor</summary>
      <form onSubmit={issue}>
        <label>
          Contributor email
          <input type="email" name="recipient" required onChange={() => setLink('')} />
        </label>
        <p className="meta">
          This registers one contributor for the session. The invitation expires in 30 minutes.
        </p>
        <button className="secondary" disabled={busy}>
          Create invitation link
        </button>
        {link && (
          <label>
            Private invitation link
            <input readOnly value={link} onFocus={(e) => e.target.select()} />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}
