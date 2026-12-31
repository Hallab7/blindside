import Trial from './trial';
export const metadata = {
  title: 'Decision exercise · Blindside',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <main className="workspace shell stack decision-room" id="main">
      <header className="room-title">
        <h1>Decision exercise</h1>
        <p>Read the play before you see the outcome.</p>
      </header>
      <Trial apiBase={['development','hosted'].includes(process.env.BLINDSIDE_ENV) ? '/trial-api/v1' : '/v1'} />
    </main>
  );
}
