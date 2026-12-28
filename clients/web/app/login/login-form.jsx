'use client';
import { useState } from 'react';

export default function Login({ localMail, destination }) {
  const [challenge, setChallenge] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const body = challenge
        ? { challengeId: challenge, code: fields.get('code'), deviceLabel: 'Web browser' }
        : { email: fields.get('email') };
      const response = await fetch('/v1/auth/' + (challenge ? 'confirm' : 'challenges'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok)
        throw new Error(
          response.status === 429
            ? 'Too many requests. Try again in 15 minutes.'
            : 'Sign-in could not finish. Check the details or request a new code.',
        );
      const value = await response.json();
      if (challenge) {
        try { localStorage.setItem('blindside.offline-owner',value.accountId); localStorage.setItem('blindside.identity-change', crypto.randomUUID()); } catch {}
        window.location.replace(destination);
      } else setChallenge(value.challengeId);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="card" onSubmit={submit}>
      {challenge ? (
        <>
          <label>
            Sign-in code
            <input name="code" autoFocus autoComplete="one-time-code" required />
          </label>
          {localMail && (
            <p className="meta">
              Development mail is saved locally in the private development-mail folder. Message ID{' '}
              <code>{challenge}</code>.
            </p>
          )}
        </>
      ) : (
        <label>
          Email address
          <input name="email" type="email" autoComplete="email" required />
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? 'Please wait…' : challenge ? 'Open my sessions' : 'Get sign-in code'}
      </button>
      {challenge && (
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            setChallenge('');
            setError('');
          }}
        >
          Use a different address
        </button>
      )}
    </form>
  );
}
