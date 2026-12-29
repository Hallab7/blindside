import { cookies } from 'next/headers';
import Link from 'next/link';
import PrivateFilm from './app/private-film';

// This optional selection lives in the local service environment. Media and
// metadata still go through the same owner-scoped review routes as the editor.
export function projectReviewId() {
  if (!['development', 'verification'].includes(process.env.BLINDSIDE_ENV)) return null;
  const id = process.env.BLINDSIDE_PROJECT_REVIEW;
  return /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id ?? '') ? id : null;
}

export async function ProjectFilm({ landing = false }) {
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
  if (review?.state !== 'ready') {
    return landing ? <div className="card stack"><h2>Practice with your footage</h2>
      <p>Open your notebook to watch your private training clip.</p><Link href="/app">Open my notebook</Link></div> : null;
  }
  return <figure className="film">
    <div className="film-head"><span>Training footage</span><span>Private</span></div>
    <PrivateFilm controls playsInline preload="metadata" width="1280" height="720"
      aria-label="Your training clip" src={'/v1/review-jobs/' + id + '/720.mp4'} />
    <figcaption><Link href={'/app/sessions/' + review.sessionId}>Open this session</Link>
      <span>{Math.round(review.durationMs / 1000)} s</span></figcaption>
  </figure>;
}
