'use client';
import { useRef, useState } from 'react';
import { ArrowRight, FolderOpen, Mail, MailCheck } from 'lucide-react';

export default function Login({ mailDirectory, destination }) {
  const [email, setEmail] = useState('');
  const [challenge, setChallenge] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const codeInput = useRef(null);
  const file =
    mailDirectory && challenge
      ? mailDirectory + (mailDirectory.includes('\\') ? '\\' : '/') + challenge + '.json'
      : '';

  async function send(confirm, code) {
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
      if (!response.ok)
        throw new Error(
          response.status === 429
            ? 'Too many requests. Try again in 15 minutes.'
            : confirm
              ? 'That code could not be verified. Check the latest message or request a new code.'
              : 'Could not send the code. Check the address and try again.',
        );
      const data = await response.json();
      if (confirm) {
        try {
          localStorage.setItem('blindside.offline-owner', data.accountId);
          localStorage.setItem('blindside.identity-change', crypto.randomUUID());
        } catch {}
        window.location.replace(destination);
      } else {
        setCopied('');
        setChallenge(data.challengeId);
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
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Please wait…' : challenge ? 'Open my sessions' : 'Get sign-in code'}
          <ArrowRight size={16} />
        </button>
      </form>
      {challenge && (
        <div className="auth-links">
          <button type="button" className="text-btn" disabled={busy} onClick={() => send(false)}>
            Request a new code
          </button>
          <button
            type="button"
            className="text-btn"
            disabled={busy}
            onClick={() => {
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
