import Link from 'next/link';
import {privateRead} from '../../../../lib/private-api';
import Player from './player';
import Coaching from './coaching';
export default async function LessonPage({params}) {
  const {id}=await params;
  const lesson=await privateRead('lessons/'+encodeURIComponent(id));
  const layers=lesson.attemptId?await privateRead('lessons/'+encodeURIComponent(id)+'/drawings'):[];
  return <main id="main" className="workspace shell stack"><Link href="/app/studio">← Decision studio</Link>
    <h1>{lesson.question}</h1><Player lesson={lesson} initial={layers}/>
    <Coaching lesson={lesson} account={(await privateRead('me')).accountId} people={await privateRead('lessons/'+encodeURIComponent(id)+'/assignment')}/></main>;
}
