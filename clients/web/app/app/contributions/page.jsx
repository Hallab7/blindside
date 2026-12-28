import Link from 'next/link';
import { privateRead } from '../../../lib/private-api';
import Contributions from './contributions';

export default async function ContributionPage() {
  return <main id="main" className="workspace shell stack">
    <Link href="/app">← My sessions</Link><h1>My camera contributions</h1>
    <Contributions initial={await privateRead('contributions')} />
  </main>;
}
