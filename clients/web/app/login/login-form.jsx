'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, FolderOpen, Mail, MailCheck } from 'lucide-react';

export default function Login({ mailDirectory, destination }) {
  const [email, setEmail] = useState('');
  const [challenge, setChallenge] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [retryAt, setRetryAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  useEffect(() => {
    if (!retryAt) return;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setSecondsLeft(seconds);
      if (!seconds) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [retryAt]);
  const waitLabel = Math.floor(secondsLeft / 60) + ':' + String(secondsLeft % 60).padStart(2, '0');
  const codeInput = useRef(null);
  useEffect(() => {
    try {
      const pending = JSON.parse(sessionStorage.getItem('blindside.pending-code'));
      if (pending?.expiresAt > Date.now()) {
        setEmail(pending.email);
        setChallenge(pending.id);
        setRetryAt(pending.retryAt);
        setSecondsLeft(Math.max(0, Math.ceil((pending.retryAt - Date.now()) / 1000)));
      }
    } catch {}
  }, []);
  const file =
    mailDirectory && challenge
      ? mailDirectory + (mailDirectory.includes('\\') ? '\\' : '/') + challenge + '.json'
      : '';

  async function send(confirm, code) {
    if (!confirm && secondsLeft) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/v1/auth/' + (confirm ? 'confirm' : 'challenges'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          confirm
            ? { challengeId: challenge, code: code.trim(), deviceLabel: 'Web browser' }
            : { email: email.trim() },
        ),
      });
      let nextRequestAt;
      if (!confirm && (response.ok || response.status === 429)) {
        const seconds = Number(response.headers.get('Retry-After')) || 60;
        setSecondsLeft(seconds);
        nextRequestAt = Date.now() + seconds * 1000;
        setRetryAt(nextRequestAt);
      }
      if (!response.ok)
        throw new Error(
          response.status === 429
            ? 'Please wait before requesting another code.'
            : confirm
              ? 'That code could not be verified. Check the latest message or request a new code.'
              : 'Could not send the code. Check the address and try again.',
        );
      const data = await response.json();
      if (confirm) {
        try {
          sessionStorage.removeItem('blindside.pending-code');
          localStorage.setItem('blindside.offline-owner', data.accountId);
          localStorage.setItem('blindside.identity-change', crypto.randomUUID());
        } catch {}
        window.location.replace(destination);
      } else {
        setCopied('');
        setChallenge(data.challengeId);
        try {
          sessionStorage.setItem('blindside.pending-code', JSON.stringify({
            id: data.challengeId, email: email.trim(), retryAt: nextRequestAt, expiresAt: Date.now() + 600000,
          }));
        } catch {}
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="auth-icon">{challenge ? <MailCheck /> : <Mail />}</div>
      <h1>{challenge ? 'Enter your code' : 'Sign in'}</h1>
      <p className="lede">
        {challenge ? (
          <>
            Use the latest code for <strong>{email}</strong>. It expires in ten minutes.
          </>
        ) : (
          'Enter your email to open your private football notebook.'
        )}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(Boolean(challenge), codeInput.current?.value);
        }}
      >
        {challenge ? (
          <>
            {file && (
              <div className="mail-file">
                <strong>
                  <FolderOpen size={16} />
                  Local development mailbox
                </strong>
                <p>
                  Open this file on your PC and copy its <code>code</code> value.
                </p>
                <code className="file-path">{file}</code>
                <button
                  type="button"
                  className="text-btn"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(file);
                      setCopied('File path copied');
                    } catch {
                      setCopied('Select the path above to copy it.');
                    }
                  }}
                >
                  Copy file path
                </button>
                <span role="status">{copied}</span>
              </div>
            )}
            <label>
              Sign-in code
              <input
                key={challenge}
                ref={codeInput}
                name="code"
                autoFocus
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                required
              />
            </label>
          </>
        ) : (
          <label>
            Email address
            <input
              key="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              disabled={busy}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setRetryAt(0);
                setSecondsLeft(0);
                setError('');
              }}
              required
            />
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy || (!challenge && secondsLeft > 0)}>
          {busy ? 'Please wait…' : challenge ? 'Open my sessions' : secondsLeft ? 'Try again in ' + waitLabel : 'Get sign-in code'}
          <ArrowRight size={16} />
        </button>
      </form>
      {challenge && (
        <div className="auth-links">
          <button type="button" className="text-btn" disabled={busy || secondsLeft > 0} onClick={() => send(false)}>
            {secondsLeft ? 'Request a new code in ' + waitLabel : 'Request a new code'}
          </button>
          <button
            type="button"
            className="text-btn"
            disabled={busy}
            onClick={() => {
              try { sessionStorage.removeItem('blindside.pending-code'); } catch {}
              setChallenge('');
              setError('');
              setCopied('');
            }}
          >
            Use a different address
          </button>
        </div>
      )}
    </>
  );
}
