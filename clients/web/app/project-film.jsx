import { cookies } from 'next/headers';
import Link from 'next/link';
import { ArrowRight, Clapperboard, Play } from 'lucide-react';
import PrivateFilm from './app/private-film';

// This optional selection lives in the local service environment. Media and
// metadata still go through the same owner-scoped review routes as the editor.
export function projectReviewId() {
  if (!['development', 'verification'].includes(process.env.BLINDSIDE_ENV)) return null;
  const id = process.env.BLINDSIDE_PROJECT_REVIEW;
  return /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id ?? '') ? id : null;
}

export async function ShowcaseFilm() {
  const response = await fetch('http://127.0.0.1:' + process.env.BLINDSIDE_PORT + '/v1/showcase', {
    cache: 'no-store',
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Training footage is unavailable.');
  const { durationMs, hasExercise } = await response.json();
  return (
    <figure className="film showcase">
      <div className="film-head">
        <span>
          <Clapperboard size={16} /> Match film
        </span>
        <span className="film-runtime">{Math.round(durationMs / 1000)} sec</span>
      </div>
      <video
        controls
        playsInline
        preload="none"
        width="1280"
        height="720"
        poster="/v1/showcase/poster.jpg"
        src="/v1/showcase/movie.mp4"
        aria-label="Featured match footage"
      />
      <figcaption>
        {hasExercise ? (
          <Link href="/trial">
            <span className="exercise-icon">
              <Play size={16} fill="currentColor" />
            </span>
            <span>Try the decision exercise</span>
            <ArrowRight size={18} />
          </Link>
        ) : (
          'Match replay'
        )}
      </figcaption>
    </figure>
  );
}

export async function ProjectFilm() {
  const id = projectReviewId();
  if (!id) return null;
  const token = (await cookies()).get('blindside_' + process.env.BLINDSIDE_ENV)?.value;
  let review;
  if (token) {
    const response = await fetch('http://127.0.0.1:' + process.env.BLINDSIDE_PORT + '/v1/review-jobs/' + id, {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store',
    });
    if (response.ok) review = await response.json();
  }
  if (review?.state !== 'ready') return null;
  return (
    <figure className="film">
      <div className="film-head">
        <span>Training footage</span>
        <span>Private</span>
      </div>
      <PrivateFilm
        controls
        playsInline
        preload="metadata"
        width="1280"
        height="720"
        aria-label="Your training clip"
        src={'/v1/review-jobs/' + id + '/720.mp4'}
      />
      <figcaption>
        <Link href={'/app/sessions/' + review.sessionId}>Open this session</Link>
        <span>{Math.round(review.durationMs / 1000)} s</span>
      </figcaption>
    </figure>
  );
}
