import Link from 'next/link';
import { readForPage } from '../../../lib/private-api';
import Library from './library';
export default async function Page() {
  const privateRead = readForPage('/app/library');
  return (
    <main className="workspace shell stack" id="main">
      <Link href="/app">← My sessions</Link>
      <h1>Film library</h1>
      <Library data={await privateRead('library')} />
    </main>
  );
}
