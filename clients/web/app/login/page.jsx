import Login from './login-form';
export default async function Page({ searchParams }) {
  const { next } = await searchParams;
  const destination =
    typeof next === 'string' && (next === '/join' || /^\/app\/sessions\/[a-f\d-]{36}$/i.test(next))
      ? next
      : '/app';
  return (
    <main id="main" className="narrow">
      <h1>Sign in</h1>
      <p className="lede">Use your email to open or recover your private football notebook.</p>
      <Login
        destination={destination}
        localMail={
          ['development', 'verification'].includes(process.env.BLINDSIDE_ENV) &&
          !process.env.BLINDSIDE_SMTP_HOST
        }
      />
    </main>
  );
}
export const dynamic = 'force-dynamic';
