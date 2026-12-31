import { join } from 'node:path';
import Login from './login-form';
import { loginDestination } from '../../lib/login-destination';

export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }) {
  const { next } = await searchParams;
  const profile = process.env.BLINDSIDE_ENV;
  if (profile === 'hosted' && (!process.env.DATABASE_URL || !process.env.BLINDSIDE_SMTP_HOST || !process.env.BLINDSIDE_MAIL_FROM)) {
    return <main id="main" className="narrow auth-panel"><h1>Sign-in is coming soon</h1><p>This notebook is waiting for its database and email connection.</p></main>;
  }
  const local =
    ['development', 'verification'].includes(profile) &&
    !(process.env.BLINDSIDE_SMTP_HOST && process.env.BLINDSIDE_MAIL_FROM);
  return (
    <main id="main" className="narrow auth-panel">
      <Login
        destination={loginDestination(next)}
        mailDirectory={local ? join(process.env.BLINDSIDE_PRIVATE_ROOT, profile, 'development-mail') : null}
      />
    </main>
  );
}
