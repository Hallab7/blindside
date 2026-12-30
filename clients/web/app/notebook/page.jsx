import Link from 'next/link';
import { ArrowRight, ChevronRight, Film, Plus, Video } from 'lucide-react';
import { privateRead } from '../../lib/private-api';
import { CreateForm, DeviceList } from './session-controls';
import { ProjectFilm } from '../project-film';

export const dynamic = 'force-dynamic';
export default async function SessionsPage() {
  const actor = await privateRead('me');
  const [sessions, devices, task] = await Promise.all([
    privateRead('sessions'),
    privateRead('devices'),
    privateRead('notebook/next-task'),
  ]);
  const sessionPage = task && '/notebook/sessions/' + task.id;
  const studioPage = task && '/notebook/studio/' + task.id;
  const next =
    task &&
    {
      upload: ['Add footage', sessionPage + '#recordings'],
      mark: ['Mark a decision point', sessionPage + '?source=' + task.source + '#decision-point'],
      write: ['Write the question', sessionPage + '?moment=' + task.moment + '#decision-builder'],
      answer: ['Open the decision', studioPage],
      reflect: ['Add your reflection', studioPage + '#reflection'],
      cue: ['Save a training cue', '/notebook/practice?lesson=' + task.id + '#new-cue'],
    }[task.action];
  return (
    <main id="main" className="workspace shell sessions-home">
      <header className="sessions-heading">
        <div>
          <h1>Your sessions</h1>
          <p className="muted">Review your match footage and mark decisions for training.</p>
        </div>
        <a href="#new-session" className="secondary new-jump">
          <Plus size={17} />
          New session
        </a>
      </header>
      {next && (
        <section className="continue-task">
          <div>
            <p>Continue training</p>
            <h2>{task.title}</h2>
          </div>
          <Link className="primary" href={next[1]}>
            {next[0]} <ArrowRight size={16} />
          </Link>
        </section>
      )}
      <div className="workspace-grid">
        <section className="stack">
          <div className="library-heading">
            <h2>Session library</h2>
            <span>
              {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
            </span>
          </div>
          <ProjectFilm />
          {sessions.length ? (
            <ul className="list session-list">
              {sessions.map((session) => (
                <li key={session.id}>
                  <Link href={'/notebook/sessions/' + session.id}>
                    <Film size={18} />
                    {session.draft.title}
                    <ChevronRight size={16} />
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
          <div className="device-section">
            <span className="meta">{actor.email}</span>
            <DeviceList devices={devices} current={actor.deviceId} />
          </div>
        </section>
        <section className="card stack session-create" id="new-session" tabIndex={-1}>
          <span className="create-icon" aria-hidden="true">
            <Plus size={22} />
          </span>
          <h2>New session</h2>
          <p className="muted">Name your session. You can add a recording next.</p>
          <CreateForm owner={actor.accountId} />
        </section>
      </div>
    </main>
  );
}
