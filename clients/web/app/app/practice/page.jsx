import Link from 'next/link';
import {privateRead} from '../../../lib/private-api';
import Practice from './practice';
export default async function PracticePage() {
  const [home,sessions,lessons]=await Promise.all([privateRead('practice'),privateRead('sessions'),privateRead('lessons')]);
  return <main id="main" className="workspace shell stack"><Link href="/app">← My sessions</Link><h1>Field practice</h1>
    <Practice home={home} sessions={sessions} lessons={lessons.filter(l=>l.attemptId)} /></main>;
}
