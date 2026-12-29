import Link from 'next/link';
import { privateRead } from '../../lib/private-api';
import { CreateForm, DeviceList } from './session-controls';
import { ProjectFilm } from '../project-film';

export const dynamic = 'force-dynamic';
export default async function SessionsPage() {
  const actor = await privateRead('me');
  const [sessions, devices] = await Promise.all([privateRead('sessions'), privateRead('devices')]);
  return (
    <main id="main" className="workspace shell">
      <div className="topline">
        <span>Personal notebook</span>
        <span className="meta">{actor.email}</span>
      </div>
      <h1>Your sessions</h1>
      <nav className="notebook-nav" aria-label="Notebook">
        <Link href="/app/library">Search film and playlists</Link>
        <Link href="/app/studio">Decision studio</Link>
        <Link href="/app/practice">Field practice</Link>
        <Link href="/app/preparation">Preparation</Link>
        <Link href="/app/schedule">Schedule and inbox</Link>
        <Link href="/app/teams">Teams and invitations</Link>
        <Link href="/app/contributions">My camera contributions</Link>
        <Link href="/app/account">Account and storage</Link>
      </nav>
      <div className="workspace-grid">
        <section className="stack">
          <h2>Session library</h2>
          <ProjectFilm />
          {sessions.length ? (
            <ul className="list">
              {sessions.map((session) => (
                <li key={session.id}>
                  <Link href={'/app/sessions/' + session.id}>{session.draft.title}</Link>
                  <p className="meta">
                    {session.draft.schedule.localDate} · {session.draft.schedule.timeZone}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Your library is empty. Create a session to add your first clip.</p>
          )}
          <DeviceList devices={devices} current={actor.deviceId} />
        </section>
        <section className="card stack">
          <h2>New session</h2>
          <CreateForm owner={actor.accountId} />
        </section>
      </div>
    </main>
  );
}
