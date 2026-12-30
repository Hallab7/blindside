import Link from 'next/link';
import { readForPage } from '../../../../lib/private-api';
import Editor from './editor';
import Invite from './invite';
import PartnerActions from '../../partner-actions';
import Author from './author';
import Alignment from './alignment';
import MatchControls from './match-controls';
import ShareRange from './share-range';
import Contributions from '../../contributions/contributions';

export const dynamic = 'force-dynamic';
export default async function SessionPage({ params, searchParams }) {
  const { id } = await params;
  const privateRead = readForPage('/notebook/sessions/' + id);
  const [session, spaces, actor] = await Promise.all([
    privateRead('sessions/' + encodeURIComponent(id)),
    privateRead('workspaces'),
    privateRead('me'),
  ]);
  const { moment, source } = await searchParams;
  const marked = session.draft.playbackNotes?.find((n) => n.id === moment);
  const selectedSource = session.sources.find((s) => s.id === (marked?.sourceId ?? source))?.id;
  const timeline = await privateRead('sessions/' + encodeURIComponent(id) + '/timeline');
  const maps = await privateRead('sessions/' + encodeURIComponent(id) + '/alignments');
  const [versions, reviews] = await Promise.all([
    privateRead('lessons'),
    privateRead('sessions/' + encodeURIComponent(id) + '/team-reviews'),
  ]);
  return (
    <main id="main" className="workspace shell session-detail">
      <Link className="back" href="/notebook">
        ← My sessions
      </Link>
      <h1>{session.draft.title}</h1>
      <p className="lede">{session.draft.schedule.localDate} · Private session</p>
      <nav className="session-index" aria-label="In this session">
        <a href="#recordings">Footage</a>
        <a href="#timeline">Timeline</a>
        <a href="#decisions">Decisions</a>
        <a href="#sharing">Sharing</a>
      </nav>
      <section id="recordings">
        <Editor
          owner={actor.accountId}
          key={selectedSource}
          session={session}
          initialSource={selectedSource}
        />
      </section>
      <section id="timeline" className="session-group">
        <MatchControls sessionId={id} owner={actor.accountId} initial={timeline} />
        <Alignment session={session} periods={timeline.periods} history={maps} />
      </section>
      <section id="decisions" className="session-group">
        <h2>Decision tools</h2>
        <Author
          key={marked?.id ?? 'full'}
          owner={actor.accountId}
          marked={marked}
          session={session}
          maps={maps}
          versions={versions.filter((v) => v.author)}
          reviews={reviews}
        />
        <PartnerActions access={await privateRead('partners')} session={id} />
      </section>
      <section id="sharing" className="session-group">
        <h2>Sharing and contributions</h2>
        <Invite sessionId={id} />
        <ShareRange
          owner={actor.accountId}
          session={session}
          teams={spaces.filter((s) => s.kind === 'team' && s.role !== 'player')}
        />
        <Contributions
          host
          initial={await privateRead('sessions/' + encodeURIComponent(id) + '/contributions')}
        />
      </section>
    </main>
  );
}
