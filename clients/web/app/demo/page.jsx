export const metadata = {
  title: 'Watch the demo | Blindside',
  description: 'Follow one football decision from match footage to the next practice session.',
  alternates: { canonical: '/demo' },
};

export default function DemoPage() {
  return (
    <main id="main" className="demo-page">
      <div className="shell">
        <div className="demo-heading">
          <h1>Blindside in action</h1>
          <span aria-label="2 minutes 8 seconds">2:08</span>
        </div>
        <video
          controls
          autoPlay
          playsInline
          preload="metadata"
          aria-label="Blindside product demo"
          poster="/demo/match-notebook-poster.jpg"
          src="/demo/blindside-match-notebook.mp4"
        >
          <track kind="captions" src="/demo/blindside-en.vtt" srcLang="en" label="English" />
        </video>
      </div>
    </main>
  );
}
