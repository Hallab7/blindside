import Link from 'next/link';
import { readForPage } from '../../../lib/private-api';
import Contributions from './contributions';

export default async function ContributionPage() {
  const privateRead = readForPage('/notebook/contributions');
  return (
    <main id="main" className="workspace shell stack">
      <Link href="/notebook">← My sessions</Link>
      <h1>My camera contributions</h1>
      <Contributions initial={await privateRead('contributions')} />
    </main>
  );
}
