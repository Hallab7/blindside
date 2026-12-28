import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {environment} from '../service/environment.mjs';
import {openEnvironment} from '../service/bootstrap.mjs';
import {createSession} from '../service/sessions.mjs';
import {beginUpload,putPart,finishUpload} from '../service/uploads.mjs';
import {saveAlignment} from '../service/alignments.mjs';
import {changeTimeline} from '../service/match.mjs';
import {publishLesson} from '../service/lessons.mjs';
const config=environment(),dir=process.argv[2];
if(config.profile!=='reviewer'||!dir)throw new Error('Use the dedicated reviewer profile and generated fixture directory.');
const ids=n=>'eab31be0-b78e-4cdd-8f71-'+String(n).padStart(12,'0');
const pool=await openEnvironment(config);
try{
  const owner=ids(1);
  await pool.query('INSERT INTO accounts(id,email) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',[owner,'exercise-author@sandbox.invalid']);
  const session=(await createSession(pool,owner,{schemaVersion:1,operationId:ids(2),baseRevision:0,draft:{title:'Support behind the ball',schedule:{localDate:'2026-12-28',localTime:'12:00:00',timeZone:'UTC'},markers:[]}})).receipt.sessionId;
  const sources=[];
  for(const [i,file] of ['near','far'].entries()){
    const data=await readFile(join(dir,file+'.mp4'));
    const upload=await beginUpload(pool,owner,{sessionId:session,operationId:ids(3+i),bytes:data.length,name:file+'.mp4',privateReview:true});
    const done=(await pool.query('SELECT source_id FROM original_uploads WHERE id=$1',[upload.id])).rows[0].source_id;
    if(done){sources.push(done);continue;}
    await putPart(pool,config.storage,owner,upload.id,0,createHash('sha256').update(data).digest('hex'),data);
    sources.push((await finishUpload(pool,config.storage,owner,upload.id)).sourceId);
  }
  await changeTimeline(pool,owner,session,{action:'period',id:ids(5),direction:'left',name:'Illustrated exercise'});
  const track=id=>({id,durationUs:6000000,anchors:[{periodUs:0,sourceUs:0},{periodUs:5000000,sourceUs:5000000}],gaps:[]});
  const map=await saveAlignment(pool,owner,session,{id:ids(6),periodId:ids(5),a:track(sources[0]),b:track(sources[1]),startUs:0,freezeUs:2000000,endUs:5500000,
    check:{clear:true,periodUs:2500000,aUs:2500000,bUs:2500000}});
  if(!map.verified)throw new Error('Synthetic source clocks failed validation.');
  await publishLesson(pool,config.storage,owner,{id:ids(7),sourceId:sources[0],mapId:ids(6),startMs:0,cutMs:2000,endMs:5500,
    question:'Where would you play as the ball arrives?',options:['Play into the forward lane','Use the supporting player','Carry the ball'],outcome:'The receiver returned the ball diagonally to the supporting player.',reviewedPrompt:true});
  await pool.query('INSERT INTO reviewer_exercise VALUES(true,$1) ON CONFLICT(singleton) DO UPDATE SET lesson_id=excluded.lesson_id',[ids(7)]);
  console.log('Reviewer exercise ready: two generated views, one validated clock mapping, one versioned decision.');
}finally{await pool.end();}
