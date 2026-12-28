'use client';
import { useRef, useState } from 'react';

export default function Invite({ sessionId }) {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(null);
  async function issue(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = fields.get('recipient'), angle = fields.get('angle'), period = fields.get('period');
    if (!pending.current || pending.current.email !== email || pending.current.angle !== angle || pending.current.period !== period)
      pending.current = { email, angle, period, operationId: crypto.randomUUID() };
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
        <label>Period<input name="period" defaultValue="First period" maxLength={80} required /></label>
        <label>Camera angle<input name="angle" defaultValue="Touchline" maxLength={80} required /></label>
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
        {link && <button type="button" onClick={async()=>{
          try {
            const response=await fetch('/v1/invitations/'+new URL(link).hash.slice(1)+'/cancel',{method:'POST'});
            if(!response.ok) throw new Error();
            setLink('');setError('');
          } catch {setError('This invitation could not be cancelled. Check whether it has already been claimed.');}
        }}>Cancel invitation</button>}
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}
