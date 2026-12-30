'use client';
import { useEffect, useState } from 'react';

export default function TeamCalendar({ teams }) {
  const [team, setTeam] = useState('');
  const [members, setMembers] = useState([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    setMembers([]);
    setMessage('');
    if (team)
      fetch('/v1/workspaces/' + team + '/roster')
        .then(async (r) => {
          if (!r.ok) throw new Error();
          const roster = await r.json();
          if (active) setMembers(roster);
        })
        .catch(() => {
          if (active) setMessage('The roster could not be loaded.');
        });
    return () => {
      active = false;
    };
  }, [team]);
  if (!teams.length) return null;
  return (
    <fieldset>
      <legend>Training audience</legend>
      <label>
        Team
        <select name="teamId" value={team} onChange={(e) => setTeam(e.target.value)}>
          <option value="">Personal calendar</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      {team && <p>Choose who can see this series. Later joiners can be scheduled separately.</p>}
      {members.map((p) => (
        <label key={p.id}>
          <input type="checkbox" name="recipient" value={p.id} />
          {p.email}
        </label>
      ))}
      <p role="status">{message}</p>
    </fieldset>
  );
}
