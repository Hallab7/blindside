'use client';
import { useState } from 'react';
export default function Coaching({ lesson, people, account, summary }) {
  const self = people[0] || {};
  const [share, setShare] = useState(self.share || false),
    [member, setMember] = useState(''),
    [messages, setMessages] = useState([]),
    [note, setNote] = useState('');
  const root = '/v1/lessons/' + lesson.id;
  async function submit(path, data, done) {
    try {
      const response = await fetch(
        root + path,
        data
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data),
            }
          : {},
      );
      if (!response.ok) throw new Error();
      done(await response.json());
    } catch {
      setNote('Thread unavailable. A committed response and accepted sharing permission are required.');
    }
  }
  function open(person) {
    setMember(person);
    setMessages([]);
    submit('/feedback/' + person, null, setMessages);
  }
  return (
    <section className="card stack">
      <h2>Assignment and feedback</h2>
      {lesson.dueAt && <p>Due {new Date(lesson.dueAt).toLocaleString()}</p>}
      {summary?.assigned > 0 && (
        <>
          <dl className="history-counts">
            {[
              'assigned',
              'accepted',
              'declined',
              'unopened',
              'withdrawn',
              'shared',
              'skipped',
              'unsure',
            ].map((key) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{summary[key]}</dd>
              </div>
            ))}
          </dl>
          <p>
            {summary.matching} of {summary.scored} shared, scored responses matched the coach rubric.
          </p>
        </>
      )}
      {!lesson.author && (
        <>
          <p>Assignment · {self.status || 'unopened'}</p>
          <label>
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> Share
            my response and reflection with the coach
          </label>
          <div className="row">
            {['accepted', 'declined'].map((status) => (
              <button
                key={status}
                onClick={() => submit('/assignment', { status, share }, () => location.reload())}
              >
                {status === 'accepted' ? 'Accept assignment' : 'Decline assignment'}
              </button>
            ))}
          </div>
          {lesson.outcome && self.share && (
            <button onClick={() => open(account)}>Open my feedback thread</button>
          )}
        </>
      )}
      {lesson.author && (
        <ul className="list">
          {people.map((person) => (
            <li key={person.id}>
              {person.email} · {person.status}
              {person.response && (
                <>
                  <p>
                    {person.response.choice} · {person.response.reason}
                  </p>
                  <p>{person.reflection}</p>
                  <button onClick={() => open(person.id)}>Open feedback</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {member && (
        <>
          <ul>
            {messages.map((m) => (
              <li key={m.id}>
                {m.timeMs / 1000}s · {m.body} · {m.resolved ? 'Resolved' : 'Open'}
                {!m.resolved && (
                  <button
                    onClick={() =>
                      submit('/feedback/' + member, { action: 'resolve', id: m.id }, setMessages)
                    }
                  >
                    Resolve
                  </button>
                )}
              </li>
            ))}
          </ul>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              submit(
                '/feedback/' + member,
                {
                  action: 'reply',
                  id: crypto.randomUUID(),
                  timeMs: Math.round(Number(d.get('seconds')) * 1000),
                  body: d.get('body'),
                },
                setMessages,
              );
            }}
          >
            <label>
              Recording time (seconds)
              <input name="seconds" type="number" step=".001" min="0" defaultValue="0" required />
            </label>
            <label>
              Feedback message
              <textarea name="body" required maxLength={1500} />
            </label>
            <button>Reply</button>
          </form>
          {!lesson.author && (
            <button
              onClick={() =>
                submit('/feedback/' + member, { action: 'mute', muted: !self.muted }, () =>
                  location.reload(),
                )
              }
            >
              {self.muted ? 'Unmute' : 'Mute'} thread
            </button>
          )}
        </>
      )}
      <p role="status">{note}</p>
    </section>
  );
}
