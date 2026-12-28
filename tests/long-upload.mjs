import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {open,stat} from 'node:fs/promises';

export async function longUpload({path,origin,call,phone,id,team,teammate}) {
  const size=(await stat(path)).size;
  assert.ok(size>2*1024**3);
  const command={operationId:randomUUID(),sessionId:id,privateReview:true,name:'Synthetic 90-minute match.mp4',bytes:size};
  const {id:transfer,partSize}=await (await call('uploads','POST',command,phone.token)).json();
  const root='uploads/'+transfer,total=Math.ceil(size/partSize);
  const breaks=new Set([.17,.52,.83].map(percent=>Math.floor(total*percent)));
  const file=await open(path,'r');
  try {
    for(let index=0;index<total;index++) {
      if(breaks.has(index)){
        const state=await (await call(root,'GET',undefined,phone.token)).json();
        assert.equal(state.parts.length,index);
        assert.equal((await (await call('uploads','POST',command,phone.token)).json()).id,transfer);
      }
      const bytes=Buffer.alloc(Math.min(partSize,size-index*partSize));
      const read=await file.read(bytes,0,bytes.length,index*partSize);
      assert.equal(read.bytesRead,bytes.length);
      const digest=createHash('sha256').update(bytes).digest('hex');
      const response=await fetch(origin+'/v1/'+root+'/parts/'+index,{method:'PUT',body:bytes,
        headers:{Authorization:'Bearer '+phone.token,'X-Part-Sha256':digest}});
      assert.equal(response.status,200);
    }
  }finally{await file.close();}
  const response=await call(root+'/complete','POST',{},phone.token);
  assert.equal(response.status,200);
  const receipt=await response.json();
  assert.deepEqual(await (await call(root+'/complete','POST',{},phone.token)).json(),receipt);
  const returned=await fetch(origin+'/v1/sources/'+receipt.sourceId,{headers:{Authorization:'Bearer '+phone.token,Range:'bytes=-1024'}});
  assert.equal(returned.status,206);assert.equal((await returned.arrayBuffer()).byteLength,1024);
  const timeline=await (await call('sessions/'+id+'/timeline','GET',undefined,phone.token)).json();
  assert.equal(timeline.metadata.find(m=>m.id===receipt.sourceId).data.durationMs,5400000);
  const share=await call('team-reviews','POST',{teamId:team,sourceId:receipt.sourceId,operationId:randomUUID(),
    title:'Last-minute support run',recipients:[teammate.accountId],terms:{purpose:'private-training',
      audience:'named-team-recipients',adultConfirmed:true,audio:false,participants:'Generated test fixture',
      venue:'Illustrated training ground',startMs:5397000,endMs:5399000,expiresAt:new Date(Date.now()+86400000).toISOString()}},phone.token);
  assert.equal(share.status,200);
  const review=(await share.json()).id;
  const segment=await call('team-reviews/'+review+'/movie','GET',undefined,teammate.token);
  assert.equal(segment.status,200);
  const clipSize=(await segment.arrayBuffer()).byteLength;
  assert.ok(clipSize>128 && clipSize<32*1024**2);
  await call('team-reviews/'+review,'DELETE',undefined,phone.token);
  assert.equal((await call('team-reviews/'+review+'/movie','GET',undefined,teammate.token)).status,404);
  console.log('Verified 90-minute original, '+size+' bytes, '+total+' parts, three resumptions and a two-second teammate review near full time.');
}
