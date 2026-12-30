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
        <div className="row"><button className="primary" disabled={busy} onClick={claim}>Accept invitation</button>
          <button disabled={busy} onClick={async()=>{setBusy(true);try{const r=await fetch('/v1/invitations/'+id+'/decline',{method:'POST'});if(!r.ok)throw new Error();sessionStorage.removeItem('blindside.pending-invitation');setId('');setMessage('Invitation declined.');}catch{setMessage('Could not decline the invitation.');}finally{setBusy(false);}}}>Decline invitation</button></div>
      )}
      {!id && <p>Open the invitation link from the organizer.</p>}
      {message && <p role="status">{message}</p>}
      {accepted && <a href="/notebook/contributions">Review filming terms and submit your camera angle</a>}
    </div>
  );
}
