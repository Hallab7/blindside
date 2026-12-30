import Link from 'next/link';
import { readForPage } from '../../../lib/private-api';
import Close from './close';
export default async function Page() {
  const privateRead = readForPage('/notebook/account');
  const [actor, history] = await Promise.all([privateRead('me'), privateRead('account/history')]);
  return (
    <main id="main" className="workspace shell stack">
      <Link href="/notebook">← My sessions</Link>
      <h1>Account and storage</h1>
      <div className="workspace-grid">
        <section className="stack">
          <h2>{actor.email}</h2>
          <p>
            {history.sessions.length} sessions · {(history.originalBytes / 1048576).toFixed(1)} MiB of
            original footage
          </p>
          <a download href="/v1/account/history">
            Download my practice history
          </a>
          <Link href="/offline/index.html">Manage offline rehearsals</Link>
          <Link href="/support">Report footage or request help</Link>
        </section>
        <Close email={actor.email} />
      </div>
    </main>
  );
}
