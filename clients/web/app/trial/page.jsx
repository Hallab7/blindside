import Trial from './trial';
export const metadata = {
  title: 'Reviewer exercise · Blindside',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <main className="workspace shell stack" id="main">
      <h1>Reviewer exercise</h1>
      <Trial />
    </main>
  );
}
