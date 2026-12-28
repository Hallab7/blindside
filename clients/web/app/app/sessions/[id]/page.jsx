import Link from 'next/link';
import { privateRead } from '../../../../lib/private-api';
import Editor from './editor';

export const dynamic = 'force-dynamic';
export default async function SessionPage({ params }) {
  const { id } = await params;
  const session = await privateRead('sessions/' + encodeURIComponent(id));
  return (
    <main id="main" className="workspace shell">
      <Link className="back" href="/app">
        ← My sessions
      </Link>
      <h1>{session.draft.title}</h1>
      <p className="lede">{session.draft.schedule.localDate} · Private session</p>
      <Editor session={session} />
    </main>
  );
}
