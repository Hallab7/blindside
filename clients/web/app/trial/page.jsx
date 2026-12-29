import Trial from './trial';
export const metadata = {
  title: 'Reviewer exercise · Blindside',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <main className="workspace shell stack" id="main">
      <h1>Reviewer exercise</h1>
      <Trial apiBase={process.env.BLINDSIDE_ENV === 'development' ? '/trial-api/v1' : '/v1'} />
    </main>
  );
}
