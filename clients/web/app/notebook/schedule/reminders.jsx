'use client';
import { useState } from 'react';
const choices = {
  N01: 'Training sessions',
  N02: 'Invitations',
  N03: 'Interrupted uploads',
  N04: 'Alignment checks',
  N05: 'Prepared sets',
  N06: 'Assignments',
  N07: 'Coach replies',
  N08: 'Field practice',
  N09: 'Interval completion',
  N10: 'Match follow-up',
  N11: 'Expiring downloads',
  N12: 'Exports',
  N13: 'Account changes',
};
export default function Reminders({ initial }) {
  const [settings, setSettings] = useState(initial),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  async function save(input) {
    const response = await fetch('/v1/reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error('Could not update reminder settings.');
    setSettings(await response.json());
  }
  return (
    <details className="card">
      <summary>Reminder settings</summary>
      <p>
        {!settings.providers.web
          ? 'Web push is unavailable in this environment. Your inbox is active.'
          : settings.device?.active
            ? 'This browser has reminders enabled.'
            : 'Choose the updates to receive on this browser.'}
      </p>
      {settings.providers.web && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            setBusy(true);
            try {
              if (
                !('Notification' in window) ||
                !('serviceWorker' in navigator) ||
                (await Notification.requestPermission()) !== 'granted'
              )
                throw new Error(
                  'Notifications are unavailable. Use your inbox or update browser permissions.',
                );
              const worker = await navigator.serviceWorker.register('/reminders/sw.js', {
                scope: '/reminders/',
              });
              if (!worker.active)
                await new Promise((resolve, reject) => {
                  const w = worker.installing || worker.waiting;
                  if (!w) return reject(new Error('Reminder worker unavailable.'));
                  w.addEventListener('statechange', () => {
                    if (w.state === 'activated') resolve();
                    if (w.state === 'redundant') reject(new Error('Reminder worker unavailable.'));
                  });
                });
              const key = Uint8Array.from(
                atob(settings.publicKey.replaceAll('-', '+').replaceAll('_', '/')),
                (c) => c.charCodeAt(0),
              );
              const subscription =
                (await worker.pushManager.getSubscription()) ||
                (await worker.pushManager.subscribe({
                  userVisibleOnly: true,
                  applicationServerKey: key,
                }));
              await save({
                channel: 'web',
                target: subscription.toJSON(),
                classes: fields.getAll('class'),
                quietStart: Number(fields.get('from')),
                quietEnd: Number(fields.get('until')),
                zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                primary: fields.has('primary'),
              });
              setMessage('Reminder settings saved.');
            } catch (err) {
              setMessage(err.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset>
            <legend>Send reminders for</legend>
            {Object.entries(choices).map(([id, label]) => (
              <label key={id}>
                <input
                  type="checkbox"
                  name="class"
                  value={id}
                  defaultChecked={(settings.device?.classes ?? ['N01', 'N08']).includes(id)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label>
            Quiet hours start (0–23)
            <input
              name="from"
              type="number"
              min="0"
              max="23"
              defaultValue={settings.device?.quietStart ?? 21}
              required
            />
          </label>
          <label>
            Quiet hours end (0–23)
            <input
              name="until"
              type="number"
              min="0"
              max="23"
              defaultValue={settings.device?.quietEnd ?? 8}
              required
            />
          </label>
          <label>
            <input type="checkbox" name="primary" defaultChecked={settings.device?.primary ?? true} />
            Use this as my primary reminder device
          </label>
          <button disabled={busy}>Enable selected reminders</button>
        </form>
      )}
      {settings.device && (
        <button
          onClick={async () => {
            try {
              await save({ action: 'disable' });
              const w = await navigator.serviceWorker?.getRegistration('/reminders/');
              await (await w?.pushManager.getSubscription())?.unsubscribe();
              setMessage('Reminders disabled.');
            } catch (err) {
              setMessage(err.message);
            }
          }}
        >
          Disable this browser
        </button>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
