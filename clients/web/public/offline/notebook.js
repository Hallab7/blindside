const scopeKey='blindside.offline-owner';
const status=document.querySelector('#status'),list=document.querySelector('#packs'),download=document.querySelector('#download');
const id=new URL(location.href).searchParams.get('lesson');
const urls=[];
let owner,db,timer;
async function request(path,options){
  const response=await fetch('/v1/'+path,{...options,headers:{'X-Expected-Account':owner || '',...options?.headers}});
  if(!response.ok)throw Object.assign(new Error(),{status:response.status});
  return response.json();
}
function store(mode,act){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('packs',mode),req=act(tx.objectStore('packs'));
    tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error);
  });
}
function element(tag,text){const e=document.createElement(tag);if(text)e.textContent=text;return e;}
function button(parent,text,fn){const b=element('button',text);parent.append(b);b.onclick=async()=>{
  b.disabled=true;try{await fn();}catch{status.textContent='Could not finish. Check your connection and available space.';}finally{b.disabled=false;}
};}
function play(parent,body){
  const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(body),v=>v.charCodeAt(0))],{type:'video/mp4'}));
  urls.push(url);const video=element('video');video.src=url;video.controls=true;video.playsInline=true;parent.append(video);
}
async function render(){
  clearTimeout(timer);urls.splice(0).forEach(URL.revokeObjectURL);list.replaceChildren();
  owner=localStorage.getItem(scopeKey);let next=Infinity;
  for(const pack of await store('readonly',s=>s.getAll())){
    if(!owner || pack.owner!==owner || pack.expires<=Date.now()){await store('readwrite',s=>s.delete(pack.id));continue;}
    next=Math.min(next,pack.expires);
    if(pack.expires-Date.now()<86400000 && navigator.onLine)request('device-events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'N11',entity:pack.id,clear:false})}).catch(()=>{});
    const card=element('article');list.append(card);card.append(element('h2',pack.question),element('p','Expires '+new Date(pack.expires).toLocaleString()));
    play(card,pack.approach);const reveal=element('details');reveal.append(element('summary','Review outcome'),element('p',pack.outcome));play(reveal,pack.reveal);card.append(reveal);
    const label=element('label','Private rehearsal reflection'),area=element('textarea');area.maxLength=2400;area.value=pack.pending?.edited??pack.reflection;label.append(area);card.append(label);
    button(card,'Save on this browser',async()=>{if(!area.value.trim())return;pack.pending={operationId:crypto.randomUUID(),original:pack.reflection,edited:area.value};await store('readwrite',s=>s.put(pack));status.textContent='Saved locally.';await render();});
    if(pack.pending)button(card,'Sync reflection',async()=>{
      try {
        const path='lessons/'+pack.id+'/sync-reflection';
        const input={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pack.pending)};
        try { await request(path,input); }
        catch(error) {
          if(error.status || !navigator.onLine)throw error;
          await new Promise(resolve=>setTimeout(resolve,350));
          await request(path,input);
        }
      }
      catch(error){if(error.status!==409)throw error;const latest=await request('lessons/'+pack.id);
        status.textContent='Another device saved: '+latest.reflection+'. Edit your local draft and save again to merge.';
        pack.reflection=latest.reflection;await store('readwrite',s=>s.put(pack));return;}
      pack.reflection=pack.pending.edited;delete pack.pending;await store('readwrite',s=>s.put(pack));status.textContent='Reflection synced.';await render();
    });
    if(pack.pending)card.append(element('p','Local reflection awaiting sync.'));
    button(card,'Remove local copy',async()=>{if(pack.pending && !confirm('Discard the unsynced reflection and downloaded clips?'))return;await store('readwrite',s=>s.delete(pack.id));await render();});
  }
  if(!list.children.length)list.append(element('p','No downloaded lessons on this browser.'));
  if(Number.isFinite(next))timer=setTimeout(()=>render(),Math.max(1,next-Date.now()));
}
async function start(){
  if('serviceWorker' in navigator){await navigator.serviceWorker.register('/offline/sw.js',{scope:'/offline/'});await navigator.serviceWorker.ready;}
  db=await new Promise((resolve,reject)=>{const r=indexedDB.open('blindside-rehearsals',1);r.onupgradeneeded=()=>r.result.createObjectStore('packs',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  try{const me=await request('me');localStorage.setItem(scopeKey,me.accountId);}catch(error){if([401,403].includes(error.status))localStorage.removeItem(scopeKey);}
  await render();if(id && owner)download.hidden=false;
  download.onclick=async()=>{download.disabled=true;try{
    const pack=await request('lessons/'+encodeURIComponent(id)+'/pack');
    if(pack.owner!==localStorage.getItem(scopeKey))throw new Error();
    const prior=await store('readonly',s=>s.get(pack.id));if(prior?.pending)throw new Error();
    await store('readwrite',s=>s.put(pack));status.textContent='Download complete.';await render();
  }catch{status.textContent='Download unavailable. Sync pending edits and check available space.';}finally{download.disabled=false;}};
}
addEventListener('storage',event=>{if(event.key===scopeKey || event.key==='blindside.identity-change')location.replace('/offline/index.html');});
document.addEventListener('visibilitychange',()=>{if(!document.hidden && db)render();});
start().catch(()=>{status.textContent='Offline storage could not be opened.';});
