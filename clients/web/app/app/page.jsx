import Link from 'next/link';
import { Film, Video } from 'lucide-react';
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
      <div className="workspace-grid">
        <section className="stack">
          <h2>Session library</h2>
          <ProjectFilm />
          {sessions.length ? (
            <ul className="list session-list">
              {sessions.map((session) => (
                <li key={session.id}>
                  <Link href={'/app/sessions/' + session.id}>
                    <Film size={18} />
                    {session.draft.title}
                  </Link>
                  <p className="meta">
                    {session.draft.schedule.localDate} · {session.draft.schedule.timeZone}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty-library">
              <Video size={28} />
              <h3>Your library is empty.</h3>
              <p>Create a session to add your first clip.</p>
            </div>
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
