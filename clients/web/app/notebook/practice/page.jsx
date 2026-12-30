import Link from 'next/link';
import { readForPage } from '../../../lib/private-api';
import Practice from './practice';
export default async function PracticePage({searchParams}) {
  const privateRead = readForPage('/notebook/practice');
  const [home, sessions, lessons] = await Promise.all([
    privateRead('practice'),
    privateRead('sessions'),
    privateRead('lessons'),
  ]);
  const {lesson} = await searchParams;
  return (
    <main id="main" className="workspace shell stack">
      <Link href="/notebook">← My sessions</Link>
      <h1>Field practice</h1>
      <Practice initialLesson={lessons.find(l=>l.id===lesson && l.attemptId)?.id} home={home} sessions={sessions} lessons={lessons.filter((l) => l.attemptId)} />
    </main>
  );
}
