async function json(path,init={}) {
  const response=await fetch('/v1/uploads'+path,init);
  if (!response.ok) throw new Error(response.status===409?'This file differs from the pending original. Choose the original file.':
    response.status===422?'This recording could not be decoded. Choose a readable MP4, MOV or WebM.':
    response.status===413?'The file exceeds the available storage.':'Upload interrupted. Select the same original to resume.');
  return response.json();
}
export async function uploadOriginal({file,sessionId,owner,signal,onProgress}) {
  const key=['blindside.upload',owner,sessionId,file.name,file.size,file.lastModified].join('.');
  const operationId=localStorage.getItem(key) || crypto.randomUUID();
  localStorage.setItem(key,operationId);
  const headers={'Content-Type':'application/json','X-Expected-Account':owner};
  const {id,partSize}=await json('',{signal,method:'POST',headers,body:JSON.stringify({
    sessionId,operationId,name:file.name,bytes:file.size,privateReview:true})});
  const state=await json('/'+id,{signal,headers});
  if (state.sourceId) {localStorage.removeItem(key);return state.sourceId;}
  const previous=new Map(state.parts.map(p=>[p.ordinal,p.digest]));
  for(let offset=0,index=0;offset<file.size;offset+=partSize,index++) {
    signal.throwIfAborted();
    const part=file.slice(offset,offset+partSize);
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await part.arrayBuffer())),
      byte=>byte.toString(16).padStart(2,'0')).join('');
    if(previous.has(index) && previous.get(index)!==digest) throw new Error('This file differs from the pending original.');
    if(!previous.has(index)) await json('/'+id+'/parts/'+index,{signal,method:'PUT',headers:{'X-Part-Sha256':digest,'X-Expected-Account':owner},body:part});
    onProgress(Math.min(file.size,offset+partSize),file.size);
  }
  const receipt=await json('/'+id+'/complete',{signal,method:'POST',headers});
  localStorage.removeItem(key);
  return receipt.sourceId;
}
