import Link from 'next/link';
import { readForPage } from '../../../../lib/private-api';
import Editor from './editor';
import PartnerActions from '../../partner-actions';
import Author from './author';
import Alignment from './alignment';
import MatchControls from './match-controls';
import ShareRange from './share-range';
import Contributions from '../../contributions/contributions';

export const dynamic = 'force-dynamic';
export default async function SessionPage({ params }) {
  const { id } = await params;
  const privateRead = readForPage('/app/sessions/' + id);
  const [session,spaces,actor] = await Promise.all([privateRead('sessions/'+encodeURIComponent(id)),privateRead('workspaces'),privateRead('me')]);
  const timeline=await privateRead('sessions/'+encodeURIComponent(id)+'/timeline');
  const maps=await privateRead('sessions/'+encodeURIComponent(id)+'/alignments');
  const [versions,reviews]=await Promise.all([privateRead('lessons'),privateRead('sessions/'+encodeURIComponent(id)+'/team-reviews')]);
  return (
    <main id="main" className="workspace shell">
      <Link className="back" href="/app">
        ← My sessions
      </Link>
      <h1>{session.draft.title}</h1>
      <p className="lede">{session.draft.schedule.localDate} · Private session</p>
      <Editor session={session} />
      <PartnerActions access={await privateRead('partners')} session={id}/>
      <MatchControls sessionId={id} owner={actor.accountId} initial={timeline} />
      <Alignment session={session} periods={timeline.periods} history={maps} />
      <Author session={session} maps={maps} versions={versions.filter(v=>v.author)} reviews={reviews}/>
      <ShareRange owner={actor.accountId} session={session} teams={spaces.filter(s=>s.kind==='team' && s.role!=='player')} />
      <Contributions host initial={await privateRead('sessions/'+encodeURIComponent(id)+'/contributions')} />
    </main>
  );
}
