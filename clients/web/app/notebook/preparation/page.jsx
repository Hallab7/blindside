import Link from 'next/link';
import { readForPage } from '../../../lib/private-api';
import Planner from './planner';
export default async function Page() {
  const privateRead = readForPage('/notebook/preparation');
  const [settings, practice] = await Promise.all([privateRead('preparation'), privateRead('practice')]);
  return (
    <main id="main" className="workspace shell stack">
      <Link href="/notebook">← My sessions</Link>
      <h1>Prepare my next session</h1>
      <Planner initial={settings} cues={practice.cues.filter((c) => !c.retired)} />
    </main>
  );
}
