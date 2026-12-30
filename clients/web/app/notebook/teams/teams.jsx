'use client';
import { useEffect, useState } from 'react';

export default function Teams({ actor, teams, offers }) {
  const [selected, setSelected] = useState(teams[0]?.id || '');
  const [members, setMembers] = useState([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const team = teams.find((item) => item.id === selected);
  const manager = team?.role === 'manager';
  const rosterPath = '/v1/workspaces/' + selected + '/roster';
  useEffect(() => {
    let active = true;
    setMembers([]);
    if (selected)
      fetch(rosterPath)
        .then(async (response) => {
          if (!response.ok) throw new Error();
          const rows = await response.json();
          if (active) setMembers(rows);
        })
        .catch(() => {
          if (active) setMessage('Could not load this roster.');
        });
    return () => {
      active = false;
    };
  }, [selected, rosterPath, revision]);

  async function submit(path, data, success, reload = false) {
    setBusy(true);
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Expected-Account': actor.accountId },
        body: JSON.stringify(data),
      });
      if (!response.ok)
        throw new Error(
          response.status === 401
            ? 'Sign in again before transferring management.'
            : 'This change could not be saved.',
        );
      if (reload) {
        location.reload();
        return;
      }
      setMessage(success);
      setRevision((previous) => previous + 1);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="workspace-grid">
      <section className="stack">
        {offers.length > 0 && (
          <section className="card stack">
            <h2>Team invitations</h2>
            {offers.map((offer) => (
              <div key={offer.id}>
                <p>
                  {offer.name} · {offer.role} {offer.season}
                </p>
                <button
                  disabled={busy}
                  onClick={() => submit('/v1/team-offers/' + offer.id + '/accept', {}, '', true)}
                >
                  Join {offer.name}
                </button>
              </div>
            ))}
          </section>
        )}
        <form
          className="card stack"
          onSubmit={(event) => {
            event.preventDefault();
            submit(
              '/v1/workspaces',
              {
                name: new FormData(event.currentTarget).get('name'),
                operationId: crypto.randomUUID(),
              },
              '',
              true,
            );
          }}
        >
          <h2>Create a team</h2>
          <label>
            Team name
            <input name="name" maxLength={100} required />
          </label>
          <button className="primary" disabled={busy}>
            Create team
          </button>
        </form>
        {team && (
          <>
            <label>
              Team
              <select value={selected} onChange={(event) => setSelected(event.target.value)}>
                {teams.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.name}
                  </option>
                ))}
              </select>
            </label>
            <h2>{team.name}</h2>
            <ul className="list">
              {members.map((person) => (
                <li key={person.id}>
                  <strong>{person.email}</strong>
                  <p>{[person.role, person.position, person.season].filter(Boolean).join(' · ')}</p>
                  {person.squad && <p>Squad · {person.squad}</p>}
                  {person.groups.length > 0 && <p>Groups · {person.groups.join(', ')}</p>}
                  {manager && (
                    <details>
                      <summary>Edit roster labels</summary>
                      <form
                        className="stack"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const fields = Object.fromEntries(new FormData(event.currentTarget));
                          submit(
                            rosterPath,
                            {
                              ...fields,
                              action: 'labels',
                              memberId: person.id,
                              groups: fields.groups
                                .split(',')
                                .map((g) => g.trim())
                                .filter(Boolean),
                            },
                            'Roster labels updated.',
                          );
                        }}
                      >
                        {['squad', 'position', 'season', 'groups'].map((key) => (
                          <label key={key}>
                            {key === 'groups'
                              ? 'Groups, separated by commas'
                              : key[0].toUpperCase() + key.slice(1)}
                            <input
                              name={key}
                              maxLength={key === 'groups' ? 1600 : 80}
                              defaultValue={key === 'groups' ? person.groups.join(', ') : person[key]}
                            />
                          </label>
                        ))}
                        <button disabled={busy}>Save roster labels</button>
                      </form>
                    </details>
                  )}
                  {manager && person.id !== actor.accountId && (
                    <div className="row">
                      <button
                        disabled={busy}
                        onClick={() =>
                          submit(
                            rosterPath,
                            { action: 'remove', memberId: person.id },
                            'Member removed.',
                          )
                        }
                      >
                        Remove member
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm('Transfer management to ' + person.email + '?'))
                            submit(rosterPath, { action: 'transfer', memberId: person.id }, '', true);
                        }}
                      >
                        Transfer management
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {!manager && (
              <button disabled={busy} onClick={() => submit(rosterPath, { action: 'leave' }, '', true)}>
                Leave team
              </button>
            )}
          </>
        )}
      </section>
      <section className="stack">
        {manager && (
          <form
            className="card stack"
            onSubmit={(event) => {
              event.preventDefault();
              submit(
                rosterPath,
                { action: 'invite', ...Object.fromEntries(new FormData(event.currentTarget)) },
                'Invitation ready in the recipient’s team inbox.',
              );
            }}
          >
            <h2>Invite a teammate</h2>
            <label>
              Account email
              <input type="email" name="email" required />
            </label>
            <label>
              Role
              <select name="role">
                <option value="player">Player</option>
                <option value="coach">Coach</option>
              </select>
            </label>
            <label>
              Season
              <input name="season" maxLength={80} />
            </label>
            <label>
              Position
              <input name="position" maxLength={80} />
            </label>
            <button className="primary" disabled={busy}>
              Send team invitation
            </button>
          </form>
        )}
        <p role="status">{message}</p>
      </section>
    </div>
  );
}
