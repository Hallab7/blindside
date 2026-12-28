import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {unzipSync} from 'fflate';

export async function exerciseDecision({call,source,phone,other}) {
  const input={id:randomUUID(),sourceId:source,question:'Where would you play next?',options:['Pass wide','Carry'],
    outcome:'A teammate received the pass.',startMs:0,cutMs:2000,endMs:4000,reviewedPrompt:true};
  assert.equal((await call('lessons','POST',input,phone.token)).status,200);
  const root='lessons/'+input.id;
  const first=await (await call(root,'GET',undefined,phone.token)).json();
  assert.equal(first.outcome,null);assert.equal(first.response,null);
  assert.equal((await call(root+'/approach','GET',undefined,phone.token)).status,200);
  assert.equal((await call(root+'/reveal','GET',undefined,phone.token)).status,404);
  assert.equal((await call(root,'GET',undefined,other.token)).status,404);
  const attempt={id:randomUUID(),choice:'Pass wide',confidence:4,reason:'Space near the touchline'};
  const otherAttempt={...attempt,id:randomUUID(),choice:'Carry'};
  const commands=[attempt,otherAttempt];
  const results=await Promise.all(commands.map(a=>call(root+'/answer','POST',a,phone.token)));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const winner=commands[results.findIndex(r=>r.status===200)];
  assert.equal((await call(root+'/answer','POST',winner,phone.token)).status,200);
  assert.equal((await call(root+'/reveal','GET',undefined,phone.token)).status,200);
  assert.equal((await call(root+'/reflection','POST',{text:'Scan the far side before receiving.'},phone.token)).status,200);
  const stroke={id:randomUUID(),angle:'A',timeMs:0,points:[[.1,.2],[.6,.7]],note:'Wide channel'};
  await call(root+'/drawings','POST',stroke,phone.token);
  const layers=await (await call(root+'/drawings','GET',undefined,phone.token)).json();
  assert.deepEqual(layers[0].points,stroke.points);
  const pack=await (await call(root+'/pack','GET',undefined,phone.token)).json();
  assert.equal(pack.owner,phone.accountId);assert.ok(pack.approach.length>100);
  assert.equal((await call(root+'/pack','GET',undefined,other.token)).status,404);
  const sync={operationId:randomUUID(),original:pack.reflection,edited:'New offline reflection'};
  assert.equal((await call(root+'/sync-reflection','POST',sync,phone.token)).status,200);
  assert.equal((await call(root+'/sync-reflection','POST',sync,phone.token)).status,200);
  assert.equal((await call(root+'/sync-reflection','POST',{...sync,operationId:randomUUID()},phone.token)).status,409);
  const checkpoint={operationId:randomUUID(),phase:'reveal',positionMs:250,revision:0};
  assert.equal((await call(root+'/checkpoint','POST',checkpoint,phone.token)).status,200);
  assert.equal((await call(root+'/checkpoint','POST',{...checkpoint,operationId:randomUUID()},phone.token)).status,409);
  const archive=await call(root+'/export','GET',undefined,phone.token);
  assert.equal(archive.status,200);
  const files=unzipSync(new Uint8Array(await archive.arrayBuffer()));
  assert.ok(files['practice.pdf']);assert.ok(files['reveal.mp4']);
  const revised={...input,id:randomUUID(),previousId:input.id,question:'Where is the next pass?'};
  assert.equal((await call('lessons','POST',revised,phone.token)).status,200);
  const original=await (await call(root,'GET',undefined,phone.token)).json();
  assert.equal(original.question,input.question);assert.equal(original.response.choice,winner.choice);
}
