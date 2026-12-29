import Link from 'next/link';
import { ShowcaseFilm } from './project-film';

export const dynamic = 'force-dynamic';

export default function Home() {
  return (
    <main id="main" className="shell landing">
      <section className="hero">
        <div className="intro">
          <h1>What would you play?</h1>
          <p>
            Pause your own match footage before the pass. Make your choice, then look again from another
            angle.
          </p>
          <Link className="primary" href="/app">
            Start a session <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <ShowcaseFilm />
      </section>
      <section id="method" className="method">
        <h2>From film to next match</h2>
        <div className="method-grid">
          <article>
            <h3>Choose a moment</h3>
            <p>Start with a clip you have permission to use. Mark the instant before the ball arrives.</p>
          </article>
          <article>
            <h3>Commit to a choice</h3>
            <p>
              Would you turn, set it back, or switch play? Keep your first answer alongside your later
              reflection.
            </p>
          </article>
          <article>
            <h3>Take it to training</h3>
            <p>Choose one cue to try on the pitch. Return with a different clip and see what you notice.</p>
          </article>
        </div>
      </section>
    </main>
  );
}
