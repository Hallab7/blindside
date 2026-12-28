import assert from 'node:assert/strict';
import { createHash,randomUUID } from 'node:crypto';

export async function exerciseIngest({call,origin,id,phone,other,clip}) {
  const command={sessionId:id,operationId:randomUUID(),name:'Original training.mp4',bytes:clip.length,privateReview:true};
  const begun=await (await call('uploads','POST',command,phone.token)).json();
  assert.ok(begun.id);
  assert.equal(begun.partSize,4194304);
  assert.deepEqual(await (await call('uploads','POST',command,phone.token)).json(),begun);
  const root='uploads/'+begun.id;
  assert.equal((await call(root,'GET',undefined,other.token)).status,404);
  assert.equal((await call(root+'/complete','POST',{},phone.token)).status,409);
  const hash=createHash('sha256').update(clip).digest('hex');
  const put=digest=>fetch(origin+'/v1/'+root+'/parts/0',{method:'PUT',headers:{Authorization:'Bearer '+phone.token,'X-Part-Sha256':digest},body:clip});
  assert.equal((await put('0'.repeat(64))).status,400);
  assert.equal((await put(hash)).status,200);
  assert.equal((await put(hash)).status,200);
  const state=await (await call(root,'GET',undefined,phone.token)).json();
  assert.deepEqual(state.parts,[{ordinal:0,digest:hash}]);
  const result=await call(root+'/complete','POST',{},phone.token);
  assert.equal(result.status,200);
  const receipt=await result.json();
  assert.deepEqual(await (await call(root+'/complete','POST',{},phone.token)).json(),receipt);
  assert.deepEqual(Buffer.from(await (await call('sources/'+receipt.sourceId,'GET',undefined,phone.token)).arrayBuffer()),clip);
  const timeline='sessions/'+id+'/timeline';
  const act=data=>call(timeline,'POST',data,phone.token);
  const first=randomUUID(),second=randomUUID(),mark=randomUUID(),undo=randomUUID();
  for(const [p,name,direction] of [[first,'First half','left'],[second,'Second half','right']])
    assert.equal((await act({action:'period',id:p,name,direction})).status,200);
  const make=(markId,periodId)=>({action:'mark',id:markId,periodId,label:'Check far shoulder',role:'midfield',pressure:'high',offsetMs:3200});
  await act(make(mark,second));await act(make(undo,first));
  await act({action:'correct',id:mark,offsetMs:3100});await act({action:'undo',id:undo});
  const detail=await (await call(timeline,'GET',undefined,phone.token)).json();
  assert.deepEqual(detail.periods.map(p=>p.direction),['left','right']);
  assert.equal(detail.marks.length,1);assert.equal(detail.marks[0].periodId,second);assert.equal(detail.marks[0].offsetMs,3100);
  assert.equal(detail.metadata[0].data.durationMs,6000);assert.equal(detail.metadata[0].data.codec,'h264');
}
