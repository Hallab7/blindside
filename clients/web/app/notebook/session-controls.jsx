'use client';
import { useState, useEffect } from 'react';

export function DeviceList({ devices, current }) {
  const [error, setError] = useState('');
  async function remove(id) {
    const here = id === current;
    try {
      const response = await fetch(here ? '/v1/auth/signout' : '/v1/devices/' + id, {
        method: here ? 'POST' : 'DELETE',
      });
      if (!response.ok) throw new Error();
      if (here) {
        try { localStorage.removeItem('blindside.offline-owner'); localStorage.setItem('blindside.identity-change', crypto.randomUUID()); } catch {}
        window.location.replace('/login');
      } else window.location.reload();
    } catch {
      setError('Device access could not be updated. Try again.');
    }
  }
  return (
    <details>
      <summary>Signed-in devices</summary>
      <ul className="list">
        {devices.map((device) => (
          <li key={device.id} className="row">
            <span>
              {device.label}
              {device.id === current ? ' (this device)' : ''}
            </span>
            <button onClick={() => remove(device.id)} className="text-btn">
              {device.id === current ? 'Sign out' : 'Revoke access'}
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}

export function CreateForm({ owner }) {
  const key = 'blindside.draft.' + owner;
  const [title, setTitle] = useState('');
  const [operation, setOperation] = useState('');
  const [schedule, setSchedule] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (draft) {
        setTitle(draft.title);
        setOperation(draft.operation);
        setSchedule(draft.schedule);
        return;
      }
    } catch {}
    setOperation(crypto.randomUUID());
  }, [key]);
  function save(value, id, when) {
    setTitle(value);
    setOperation(id);
    setSchedule(when);
    try {
      sessionStorage.setItem(key, JSON.stringify({ title: value, operation: id, schedule: when }));
    } catch {
      setMessage('Local draft storage is unavailable. Keep this page open until the session is saved.');
    }
  }
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    const now = new Date();
    const two = (x) => String(x).padStart(2, '0');
    const when = schedule || {
      localDate: [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('-'),
      localTime: [two(now.getHours()), two(now.getMinutes()), two(now.getSeconds())].join(':'),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
    const id = operation || crypto.randomUUID();
    save(title, id, when);
    try {
      const response = await fetch('/v1/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Expected-Account': owner },
        body: JSON.stringify({
          schemaVersion: 1,
          operationId: id,
          baseRevision: 0,
          draft: { title: title.trim(), schedule: when, markers: [] },
        }),
      });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (response.status === 409) {
        setMessage('The active account or command has changed. Refresh to review your notebook. Your draft is still saved.');
        return;
      }
      if (!response.ok) throw new Error();
      const receipt = await response.json();
      try {
        sessionStorage.removeItem(key);
      } catch {}
      window.location.assign('/notebook/sessions/' + receipt.sessionId);
    } catch {
      setMessage('Session is still pending. Retry when the connection returns.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <label>
        Session title
        <input
          value={title} disabled={!operation}
          onChange={(e) => save(e.target.value, crypto.randomUUID(), null)}
          maxLength={160}
          required
          placeholder="Sunday five-a-side"
        />
      </label>
      <p className="meta">Only you can open this session.</p>
      <button className="primary" disabled={busy || !title.trim()}>
        {busy ? 'Saving…' : 'Create session'}
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
