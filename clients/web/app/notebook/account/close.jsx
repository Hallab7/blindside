'use client';
import { useState } from 'react';
export default function Close({ email }) {
  const [message, setMessage] = useState(''),
    [closed, setClosed] = useState(false);
  return (
    <section className="card stack">
      <h2>Close account</h2>
      {closed ? (
        <p role="status">{message}</p>
      ) : (
        <details>
          <summary>Remove my notebook and account</summary>
          <p>
            This removes your originals, decisions and notebook from this service and signs out your
            devices. Transfer management of active teams first. Save any personal history you want to
            retain.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              try {
                const r = await fetch('/v1/account/close', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ email: fields.get('email'), confirm: fields.get('confirm') }),
                });
                if (!r.ok)
                  throw new Error(
                    r.status === 409
                      ? 'Transfer active team management first.'
                      : r.status === 401
                        ? 'Sign in again before closing this account.'
                        : 'Check your email and confirmation.',
                  );
                const result = await r.json();
                localStorage.removeItem('blindside.offline-owner');
                localStorage.setItem('blindside.identity-change', crypto.randomUUID());
                indexedDB.deleteDatabase('blindside-rehearsals');
                setMessage(
                  'Account removed. Receipt ' +
                    result.receipt +
                    (result.externalRemovalPending
                      ? '. External provider cleanup requires follow-up.'
                      : ''),
                );
                setClosed(true);
              } catch (err) {
                setMessage(err.message);
              }
            }}
          >
            <label>
              Confirm account email
              <input name="email" type="email" placeholder={email} required />
            </label>
            <label>
              Type DELETE to confirm
              <input name="confirm" required pattern="DELETE" />
            </label>
            <button>Delete account</button>
          </form>
          <p role="status">{message}</p>
        </details>
      )}
    </section>
  );
}
