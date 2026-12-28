'use client';
import { useEffect, useState } from 'react';

export default function Invitation() {
  const [id, setId] = useState('');
  const [message, setMessage] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (location.hash) {
      const value = location.hash.slice(1);
      history.replaceState(null, '', '/join');
      if (/^[\da-f-]{36}$/i.test(value)) sessionStorage.setItem('blindside.pending-invitation', value);
    }
    setId(sessionStorage.getItem('blindside.pending-invitation') ?? '');
  }, []);
  async function claim() {
    setBusy(true);
    try {
      const response = await fetch('/v1/invitations/' + id + '/claim', { method: 'POST' });
      if (response.status === 401) {
        location.assign('/login?next=/join');
        return;
      }
      if (!response.ok)
        throw new Error(
          'This invitation is unavailable for this account. Check the address or ask the organizer for a fresh invitation.',
        );
      sessionStorage.removeItem('blindside.pending-invitation');
      setAccepted(true);
      setMessage('You are registered as a contributor for this session.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
<div className="stack">
      {id && !accepted && (
        <button className="primary" disabled={busy} onClick={claim}>
          Accept invitation
        </button>
      )}
      {!id && <p>Open the invitation link from the organizer.</p>}
      {message && <p role="status">{message}</p>}
      {accepted && <a href="/app/contributions">Review filming terms and submit your camera angle</a>}
    </div>
  );
}
