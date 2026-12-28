const dbName='blindside-camera-v1';

function database() {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(dbName,1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      db.createObjectStore('takes',{keyPath:'id'}).createIndex('workspace','workspace');
      db.createObjectStore('parts',{keyPath:['id','ordinal']});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
async function transact(stores,mode,operation) {
  const db=await database();
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(stores,mode);
      const result=operation(tx);
      tx.oncomplete=()=>resolve(result?.result);
      tx.onabort=tx.onerror=()=>reject(tx.error || new Error('Local recording could not be saved.'));
    });
  } finally {db.close();}
}
export const saveTake=take=>transact(['takes'],'readwrite',tx=>tx.objectStore('takes').put(take));
export const appendPart=(id,ordinal,blob)=>transact(['parts'],'readwrite',tx=>tx.objectStore('parts').add({id,ordinal,blob}));
export const takesFor=workspace=>transact(['takes'],'readonly',tx=>tx.objectStore('takes').index('workspace').getAll(workspace));
const range=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
export async function takeFile(take) {
  const parts=await transact(['parts'],'readonly',tx=>tx.objectStore('parts').getAll(range(take.id)));
  if(!parts.length) throw new Error('No complete local recording fragment is available.');
  const extension=take.type.includes('mp4')?'mp4':'webm';
  return new File(parts.map(part=>part.blob),'Training-'+take.id+'.'+extension,{type:take.type,lastModified:take.started});
}
export const discardTake=id=>transact(['takes','parts'],'readwrite',tx=>{
  tx.objectStore('parts').delete(range(id));tx.objectStore('takes').delete(id);
});
