import Link from 'next/link';
import { readForPage } from '../../../lib/private-api';

export default async function Studio() {
  const privateRead = readForPage('/notebook/studio');
  const lessons = await privateRead('lessons');
  return (
    <main id="main" className="workspace shell stack">
      <Link href="/notebook">← My sessions</Link>
      <h1>Decision studio</h1>
      {!lessons.length && <p>Open a session with footage to publish your first decision.</p>}
      <ul className="list">
        {lessons.map((l) => (
          <li key={l.id}>
            <Link href={'/notebook/studio/' + l.id}>{l.question}</Link>
            <p className="meta">
              Version {l.version} ·{' '}
              {l.attemptId ? 'Answered' : l.author ? 'Author rehearsal' : 'Ready to try'}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
