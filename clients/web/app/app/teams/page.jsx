import Link from 'next/link';
import { privateRead } from '../../../lib/private-api';
import Teams from './teams';

export default async function TeamPage() {
  const [actor, spaces, offers] = await Promise.all([
    privateRead('me'), privateRead('workspaces'), privateRead('team-offers'),
  ]);
  return <main id="main" className="workspace shell stack">
    <Link href="/app">← My sessions</Link><h1>Your teams</h1>
    <Teams actor={actor} teams={spaces.filter(space => space.kind === 'team')} offers={offers} />
  </main>;
}
