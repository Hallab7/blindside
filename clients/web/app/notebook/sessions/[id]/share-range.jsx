'use client';
import { useEffect, useState, useRef } from 'react';

export default function ShareRange({ session, teams, owner }) {
  const [team, setTeam] = useState(teams[0]?.id ?? '');
  const [roster, setRoster] = useState([]);
  const [selected, setSelected] = useState([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(null);
  useEffect(() => {
    let active = true;
    setRoster([]);
    setSelected([]);
    if (team)
      fetch('/v1/workspaces/' + team + '/roster')
        .then(async (response) => {
          if (!response.ok) throw new Error();
          const list = await response.json();
          if (active) setRoster(list);
        })
        .catch(() => {
          if (active) setMessage('Could not load the roster.');
        });
    return () => {
      active = false;
    };
  }, [team]);
  if (!teams.length || !session.sources.length) return null;
  async function share(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const recipients = data.getAll('recipient');
    if (!recipients.length) {
      setMessage('Select at least one named recipient.');
      return;
    }
    const payload = {
      teamId: team,
      sourceId: data.get('source'),
      title: data.get('title'),
      recipients,
      phaseLimited: data.has('phaseLimited'),
      terms: {
        audience: 'named-team-recipients',
        purpose: 'private-training',
        adultConfirmed: data.has('confirm'),
        audio: data.has('audio'),
        participants: data.get('participant'),
        venue: data.get('venue'),
        startMs: Math.round(Number(data.get('from')) * 1000),
        endMs: Math.round(Number(data.get('to')) * 1000),
        expiresAt: new Date(data.get('expiry') + 'T23:59:59').toISOString(),
      },
    };
    const key = JSON.stringify(payload);
    if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    try {
      const response = await fetch('/v1/team-reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Expected-Account': owner },
        body: JSON.stringify({ ...payload, operationId: pending.current.id }),
      });
      if (!response.ok)
        throw new Error(
          'Could not share this range. Check the range, recording ownership and team membership.',
        );
      setMessage('The selected teammates can now review this range in Teams.');
      pending.current = null;
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Share a permitted range with teammates</summary>
      <form className="card stack" onSubmit={share}>
        <label>
          Review title
          <input name="title" required maxLength={160} />
        </label>
        <label>
          Team
          <select value={team} onChange={(event) => setTeam(event.target.value)}>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Named recipients</legend>
          <label>
            Start from a roster group
            <select
              value=""
              onChange={(event) => {
                const [field, value] = JSON.parse(event.target.value);
                setSelected(
                  roster
                    .filter((person) =>
                      field === 'groups' ? person.groups.includes(value) : person[field] === value,
                    )
                    .map((person) => person.id),
                );
              }}
            >
              <option value="" disabled>
                Choose a group
              </option>
              {['role', 'squad', 'position', 'season', 'groups'].map((field) => (
                <optgroup key={field} label={field}>
                  {[...new Set(roster.flatMap((person) => person[field] || []))]
                    .filter(Boolean)
                    .sort()
                    .map((value) => (
                      <option key={value} value={JSON.stringify([field, value])}>
                        {value}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          {roster.map((person) => (
            <label key={person.id}>
              <input
                type="checkbox"
                name="recipient"
                value={person.id}
                checked={selected.includes(person.id)}
                onChange={(event) =>
                  setSelected((old) =>
                    event.target.checked ? [...old, person.id] : old.filter((id) => id !== person.id),
                  )
                }
              />
              {person.email}
            </label>
          ))}
        </fieldset>
        <label>
          Owned recording
          <select name="source">
            {session.sources
              .filter((item) => item.origin !== 'contributor')
              .map((item, i) => (
                <option key={item.id} value={item.id}>
                  Recording {i + 1}
                </option>
              ))}
          </select>
        </label>
        <label>
          From (seconds)
          <input name="from" type="number" min="0" step=".001" defaultValue="0" required />
        </label>
        <label>
          To (seconds)
          <input name="to" type="number" min=".001" step=".001" required />
        </label>
        <label>
          Participant permission reference
          <input name="participant" required maxLength={200} />
        </label>
        <label>
          Venue permission reference
          <input name="venue" required maxLength={200} />
        </label>
        <label>
          Permission ends
          <input type="date" name="expiry" required />
        </label>
        <label>
          <input type="checkbox" name="phaseLimited" /> Reserve for an unseen decision. Recipients can
          view the approach only after publication.
        </label>
        <label>
          <input type="checkbox" name="audio" /> Permit sound
        </label>
        <label>
          <input type="checkbox" name="confirm" required /> I have permission to share this range with
          these adults for private training.
        </label>
        <button disabled={busy}>Share range</button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
