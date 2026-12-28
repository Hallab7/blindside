import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { reviewMovie, availableReviews } from '../service/team-reviews.mjs';

export async function exerciseAudience({pool,call,host,team,source,terms}) {
  const members=[];
  for (let i=0;i<7;i++) {
    const id=randomUUID();
    await pool.query('INSERT INTO accounts(id,email) VALUES($1,$2)',[id,id+'@example.test']);
    members.push(id);
  }
  async function join(id) {
    await pool.query("INSERT INTO team_memberships(workspace_id,account_id,role) VALUES($1,$2,'player')",[team,id]);
  }
  for(const id of members.slice(0,6)) await join(id);
  const command={teamId:team,sourceId:source,operationId:randomUUID(),title:'Look before receiving',
    terms:{...terms,audience:'named-team-recipients'},recipients:members.slice(0,6)};
  const response=await call('team-reviews','POST',command,host.token);
  assert.equal(response.status,200);
  const review=await response.json();
  assert.deepEqual(await (await call('team-reviews','POST',command,host.token)).json(),review);
  for (const id of members.slice(0,6)) {
    assert.equal((await availableReviews(pool,id))[0].id,review.id);
    assert.ok((await reviewMovie(pool,id,review.id)).bytes.length>0);
  }
  const lessonId=randomUUID(), player=members[1];
  const publish={id:lessonId,sourceId:source,teamReviewId:review.id,question:'Which lane?',options:['Left','Right'],
    criterion:'Left',outcome:'Play continued left.',startMs:0,cutMs:800,endMs:1600,reviewedPrompt:true};
  assert.equal((await call('lessons','POST',publish,host.token)).status,200);
  const {respondAssignment,assignmentStatus,feedback,practiceHome}=await import('../service/practice.mjs');
  const {answerLesson}=await import('../service/lessons.mjs');
  await respondAssignment(pool,player,lessonId,{status:'accepted',share:true});
  await assert.rejects(feedback(pool,host.accountId,lessonId,player),{status:404});
  await answerLesson(pool,player,lessonId,{id:randomUUID(),choice:'Left',confidence:3,reason:'Open lane'});
  const message={action:'reply',id:randomUUID(),timeMs:500,body:'Look at the support run.'};
  assert.equal((await feedback(pool,host.accountId,lessonId,player,message))[0].body,message.body);
  await feedback(pool,player,lessonId,player,{action:'resolve',id:message.id});
  assert.equal((await feedback(pool,player,lessonId,player))[0].resolved,true);
  await respondAssignment(pool,player,lessonId,{status:'accepted',share:false});
  assert.equal((await assignmentStatus(pool,host.accountId,lessonId)).find(row=>row.id===player).response,null);
  await assert.rejects(feedback(pool,host.accountId,lessonId,player),{status:404});
  assert.equal((await practiceHome(pool,player)).counts.scored,0); // Full review already played as rehearsal.
  await join(members[6]);
  assert.equal((await availableReviews(pool,members[6])).length,0);
  await assert.rejects(reviewMovie(pool,members[6],review.id),{status:404});
  await pool.query('DELETE FROM team_memberships WHERE workspace_id=$1 AND account_id=$2',[team,members[0]]);
  await join(members[0]);
  await assert.rejects(reviewMovie(pool,members[0],review.id),{status:404});
  assert.equal((await call('team-reviews/'+review.id,'DELETE',undefined,host.token)).status,200);
  await assert.rejects(reviewMovie(pool,members[1],review.id),{status:404});
}
