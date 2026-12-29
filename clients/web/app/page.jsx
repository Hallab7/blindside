import Link from 'next/link';
import { ArrowRight, BadgeCheck, Clapperboard, Route, ScanLine } from 'lucide-react';
import TrainingSpaces from './training-spaces';
import { ShowcaseFilm } from './project-film';

export const dynamic = 'force-dynamic';

const steps = [
  [
    ScanLine,
    'Choose a moment',
    'Start with footage you have permission to use. Mark the instant before the ball arrives.',
  ],
  [
    Clapperboard,
    'Commit to a choice',
    'Turn, set it back, or switch play? Record your first read, then watch how the move unfolds.',
  ],
  [
    Route,
    'Take it to training',
    'Choose one cue for the pitch. Return with a different clip and see what you notice.',
  ],
];

export default function Home() {
  return (
    <main id="main" className="landing">
      <section className="hero">
        <div className="pitch-lines" aria-hidden="true">
          <i />
          <i />
        </div>
        <div className="intro shell">
          <p className="section-label">
            <BadgeCheck size={17} />
            Football decision training
          </p>
          <h1>
            What would <em>you play?</em>
          </h1>
          <p className="lead">
            Pause your match footage before the pass. Choose your next move, then watch the play unfold.
          </p>
          <div className="hero-actions">
            <Link className="primary" href="/app">
              Start a session <ArrowRight size={18} />
            </Link>
            <Link className="outline" href="/how-it-works">
              How it works
            </Link>
          </div>
        </div>
      </section>
      <ShowcaseFilm />
      <section id="method" className="method shell">
        <p className="section-label">
          <BadgeCheck size={17} />
          Training method
        </p>
        <div className="section-head">
          <h2>
            From film <em>to next match.</em>
          </h2>
          <Link href="/coaches">
            For coaches <ArrowRight size={16} />
          </Link>
        </div>
        <div className="method-grid">
          {steps.map(([Icon, title, copy]) => (
            <article key={title}>
              <Icon size={36} strokeWidth={1.5} />
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>
      <TrainingSpaces />
    </main>
  );
}
