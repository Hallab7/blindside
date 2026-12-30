import Link from 'next/link';
import { readForPage } from '../../../lib/private-api';
import Teams from './teams';

export default async function TeamPage() {
  const privateRead = readForPage('/notebook/teams');
  const [actor, spaces, offers, reviews] = await Promise.all([
    privateRead('me'),
    privateRead('workspaces'),
    privateRead('team-offers'),
    privateRead('team-reviews'),
  ]);
  return (
    <main id="main" className="workspace shell stack">
      <Link href="/notebook">← My sessions</Link>
      <h1>Your teams</h1>
      <Teams actor={actor} teams={spaces.filter((space) => space.kind === 'team')} offers={offers} />
      {reviews.length > 0 && (
        <section className="stack">
          <h2>Shared with you</h2>
          {reviews.map((review) => (
            <article key={review.id} className="card stack">
              <h3>{review.title}</h3>
              <video controls preload="metadata" src={'/v1/team-reviews/' + review.id + '/movie'} />
              <p>Available until {new Date(review.expiresAt).toISOString().slice(0, 10)}</p>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
