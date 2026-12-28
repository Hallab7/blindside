import Link from 'next/link';
import { readForPage } from '../../../../lib/private-api';
import Player from './player';
import PartnerActions from '../../partner-actions';
import Coaching from './coaching';
export default async function LessonPage({ params }) {
  const { id } = await params;
  const privateRead = readForPage('/app/studio/' + id);
  const lesson = await privateRead('lessons/' + encodeURIComponent(id));
  const layers = lesson.outcome
    ? await privateRead('lessons/' + encodeURIComponent(id) + '/drawings')
    : [];
  return (
    <main id="main" className="workspace shell stack">
      <Link href="/app/studio">← Decision studio</Link>
      <h1>{lesson.question}</h1>
      <Player
        lesson={lesson}
        initial={layers}
        checkpoint={await privateRead('lessons/' + id + '/checkpoint')}
      />
      <PartnerActions access={await privateRead('partners')} lesson={lesson} />
      <Coaching
        lesson={lesson}
        summary={lesson.author ? await privateRead('lessons/' + id + '/assignment-summary') : null}
        account={(await privateRead('me')).accountId}
        people={await privateRead('lessons/' + encodeURIComponent(id) + '/assignment')}
      />
    </main>
  );
}
