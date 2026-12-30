import Link from 'next/link';
import { readForPage } from '../../../../lib/private-api';
import Player from './player';
import PartnerActions from '../../partner-actions';
import Coaching from './coaching';
export default async function LessonPage({ params }) {
  const { id } = await params;
  const privateRead = readForPage('/notebook/studio/' + id);
  const lesson = await privateRead('lessons/' + encodeURIComponent(id));
  const { accountId } = await privateRead('me');
  const layers = lesson.outcome ? await privateRead('lessons/' + encodeURIComponent(id) + '/drawings') : [];
  return (
    <main id="main" className="workspace shell stack">
      <Link href="/notebook/studio">← Decision studio</Link>
      <h1>{lesson.question}</h1>
      <p className="muted">
        {lesson.outcome
          ? 'Review the outcome and save a reflection. Then choose a cue to take to training.'
          : lesson.author
            ? 'Rehearse your decision. Commit to a choice, then replay the outcome.'
            : 'Watch the approach and commit to your first choice.'}
      </p>
      <Player
        account={accountId}
        key={accountId + ':' + lesson.id}
        notebook
        lesson={lesson}
        initial={layers}
        checkpoint={await privateRead('lessons/' + id + '/checkpoint')}
      />
      <PartnerActions access={await privateRead('partners')} lesson={lesson} />
      <Coaching
        lesson={lesson}
        summary={lesson.author ? await privateRead('lessons/' + id + '/assignment-summary') : null}
        account={accountId}
        people={await privateRead('lessons/' + encodeURIComponent(id) + '/assignment')}
      />
    </main>
  );
}
