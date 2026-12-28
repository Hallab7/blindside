'use client';
import { useState } from 'react';
export default function Report() {
  const [receipt, setReceipt] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  if (receipt)
    return (
      <section aria-live="polite">
        <h2>Request received</h2>
        <p>Keep this reference for follow-up.</p>
        <code>{receipt}</code>
      </section>
    );
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          const r = await fetch('/v1/support', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
          });
          if (!r.ok) throw new Error();
          setReceipt((await r.json()).receipt);
        } catch {
          setError('Could not file the request. Your entry is still here.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Request type
        <select name="kind">
          {['withdrawal', 'accessibility', 'support', 'abuse', 'account removal'].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </label>
      <label>
        Session or clip reference (if known)
        <input name="reference" maxLength={200} />
      </label>
      <label>
        What happened?
        <textarea name="description" required maxLength={1600} />
      </label>
      <label>
        Reply email (optional)
        <input type="email" name="email" maxLength={254} />
      </label>
      <button className="primary" disabled={busy}>
        Send request
      </button>
      <p role="status">{error}</p>
    </form>
  );
}
