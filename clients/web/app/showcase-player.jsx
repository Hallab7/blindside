'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Pause, Play } from 'lucide-react';

export default function ShowcasePlayer({ durationMs, hasExercise }) {
  const video = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  async function replay() {
    const player = video.current;
    if (!player.paused) {
      player.pause();
      return;
    }
    try {
      setError('');
      await player.play();
    } catch {
      setError('Use the video controls to play the full replay.');
    }
  }
  return (
    <figure className="film showcase">
      <figcaption className="showcase-choice">
        <strong>
          Match film <small>{Math.round(durationMs / 1000)} sec</small>
        </strong>
        <div>
          {hasExercise && (
            <Link className="primary" href="/trial">
              Try the decision <ArrowRight size={16} />
            </Link>
          )}
          <button className="secondary" onClick={replay}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? 'Pause full replay' : 'Watch full replay'}
          </button>
        </div>
      </figcaption>
      <video
        ref={video}
        controls
        playsInline
        preload="none"
        width="1280"
        height="720"
        poster="/v1/showcase/poster.jpg"
        src="/v1/showcase/movie.mp4"
        aria-label="Featured match footage"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      {error && <p role="status">{error}</p>}
    </figure>
  );
}
