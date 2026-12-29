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
      <Trial apiBase={process.env.BLINDSIDE_ENV === 'development' ? '/trial-api/v1' : '/v1'} />
    </main>
  );
}
