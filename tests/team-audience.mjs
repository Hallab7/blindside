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
  const inputs=(await pool.query(`SELECT a.session_id,b.id AS second,m.data FROM session_sources a JOIN session_sources b
    ON b.session_id=a.session_id AND b.id<>a.id AND b.digest=a.digest JOIN original_metadata m ON m.source_id=b.id WHERE a.id=$1 LIMIT 1`,[source])).rows[0];
  // The two test originals are byte-identical. This exercises recipient intersection, independently of field alignment quality.
  await pool.query('INSERT INTO original_metadata(source_id,data) VALUES($1,$2) ON CONFLICT DO NOTHING',[source,inputs.data]);
  const period=randomUUID(),mapId=randomUUID(),track=id=>({id,anchors:[{periodUs:0,sourceUs:0},{periodUs:5000000,sourceUs:5000000}],gaps:[],durationUs:6000000});
  await call('sessions/'+inputs.session_id+'/timeline','POST',{action:'period',id:period,name:'Paired exercise',direction:'right'},host.token);
  const map=await (await call('sessions/'+inputs.session_id+'/alignments','POST',{id:mapId,periodId:period,a:track(source),b:track(inputs.second),startUs:1000000,freezeUs:1800000,endUs:3000000,
    check:{periodUs:2000000,aUs:2000000,bUs:2000000,clear:true}},host.token)).json();assert.equal(map.verified,true);
  async function scopedClip(sourceId,recipients){return (await (await call('team-reviews','POST',{...command,operationId:randomUUID(),sourceId,recipients,phaseLimited:true},host.token)).json()).id;}
  const learners=[];
  for(let i=0;i<6;i++){
    const id=randomUUID();
    await pool.query('INSERT INTO accounts(id,email) VALUES($1,$2)',[id,id+'@example.test']);
    await join(id);learners.push(id);
  }
  const assessment=randomUUID(), grant=await scopedClip(source,learners);
  const task={...publish,id:assessment,options:['Left','Right','Carry'],criteria:['Right','Carry'],
    criterion:null,teamReviewId:grant,dueAt:'2027-01-10T15:00:00.000Z'};
  assert.equal((await call('lessons','POST',task,host.token)).status,200);
  for(const [i,choice] of ['Right','Carry','Left','Unsure','Skip','Left'].entries()){
    await respondAssignment(pool,learners[i],assessment,{status:'accepted',share:true});
    await answerLesson(pool,learners[i],assessment,{id:randomUUID(),choice,confidence:3,reason:'Available lane'});
  }
  await pool.query('DELETE FROM team_memberships WHERE workspace_id=$1 AND account_id=$2',[team,learners[5]]);
  const summaryPath='lessons/'+assessment+'/assignment-summary';
  const score=await (await call(summaryPath,'GET',undefined,host.token)).json();
  assert.deepEqual([score.assigned,score.withdrawn,score.shared,score.matching,score.scored,score.unsure,score.skipped],[6,1,5,2,3,1,1]);
  await respondAssignment(pool,learners[1],assessment,{status:'accepted',share:false});
  const privateScore=await (await call(summaryPath,'GET',undefined,host.token)).json();
  assert.deepEqual([privateScore.matching,privateScore.scored],[1,2]);
  const primary=await scopedClip(source,members.slice(0,3)),secondary=await scopedClip(inputs.second,members.slice(1,4)),pairedId=randomUUID();
  assert.equal((await call('lessons','POST',{...publish,id:pairedId,mapId,teamReviewId:primary,reviewB:secondary},host.token)).status,200);
  const {lessonDetail,lessonMovie}=await import('../service/lessons.mjs');
  for(const inOnlyOneGrant of [members[0],members[3]])await assert.rejects(lessonDetail(pool,inOnlyOneGrant,pairedId),{status:404});
  await assert.rejects(lessonMovie(pool,player,pairedId,'opposite'),{status:404});
  await answerLesson(pool,player,pairedId,{id:randomUUID(),choice:'Right',confidence:2,reason:'Available space'});
  assert.ok((await lessonMovie(pool,player,pairedId,'opposite')).bytes.length>0);
  assert.equal((await call('team-reviews/'+secondary,'DELETE',undefined,host.token)).status,200);
  await assert.rejects(lessonDetail(pool,player,pairedId),{status:404});
  assert.equal((await lessonDetail(pool,player,lessonId)).question,publish.question);
  const {scheduleHome}=await import('../service/schedule.mjs');
  const calendar={action:'save',series:randomUUID(),revision:0,from:0,label:'Tuesday team practice',local:'2099-05-05T18:00',zone:'Europe/London',
    weeks:2,fold:'earlier',teamId:team,recipients:[members[0],members[1]]};
  assert.equal((await call('schedule','POST',calendar,host.token)).status,200);
  const scheduleFor=async id=>(await scheduleHome(pool,{accountId:id,deviceId:randomUUID()})).sessions.filter(s=>s.series===calendar.series);
  assert.equal((await scheduleFor(members[0])).length,2);
  assert.equal((await scheduleFor(members[1]))[0].editable,false);
  await join(members[6]);
  assert.equal((await scheduleFor(members[6])).length,0);
  const rosterPath='workspaces/'+team+'/roster';
  for(const memberId of members.slice(-2)){
    const labels={action:'labels',memberId,season:'Winter',squad:'Reserves',position:'Forward',groups:['Attack']};
    assert.equal((await call(rosterPath,'POST',labels,host.token)).status,200);
  }
  const roster=await (await call(rosterPath,'GET',undefined,host.token)).json();
  assert.deepEqual(roster.filter(person=>person.groups.includes('Attack')).map(person=>person.id).sort(),members.slice(-2).sort());
  assert.equal((await availableReviews(pool,members[6])).length,0);
  await assert.rejects(reviewMovie(pool,members[6],review.id),{status:404});
  await pool.query('DELETE FROM team_memberships WHERE workspace_id=$1 AND account_id=$2',[team,members[0]]);
  await join(members[0]);
  assert.equal((await scheduleFor(members[0])).length,0);
  await assert.rejects(reviewMovie(pool,members[0],review.id),{status:404});
  assert.equal((await call('team-reviews/'+review.id,'DELETE',undefined,host.token)).status,200);
  await assert.rejects(reviewMovie(pool,members[1],review.id),{status:404});
}
