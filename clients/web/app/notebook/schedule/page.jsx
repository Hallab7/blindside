import Link from 'next/link';
import { readForPage } from '../../../lib/private-api';
import Schedule from './schedule';
import Reminders from './reminders';
export default async function Page() {
  const privateRead = readForPage('/notebook/schedule');
  const [data, me] = await Promise.all([privateRead('schedule'), privateRead('me')]);
  return (
    <main className="workspace shell stack" id="main">
      <Link href="/notebook">← My sessions</Link>
      <h1>Schedule and inbox</h1>
      <Schedule
        initial={data}
        device={me.deviceId}
        teams={(await privateRead('workspaces')).filter(
          (w) => w.kind === 'team' && ['coach', 'manager'].includes(w.role),
        )}
      />
      <Reminders initial={await privateRead('reminders')} />
    </main>
  );
}
