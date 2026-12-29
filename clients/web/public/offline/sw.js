const cacheName='blindside-rehearsal-shell-2';
const assets=['/offline/index.html','/offline/notebook.js'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.delete('blindside-rehearsal-shell-1').then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin || event.request.method!=='GET')return;
  const asset=url.pathname==='/offline/'?assets[0]:url.pathname;
  if(assets.includes(asset))event.respondWith(fetch(event.request).catch(()=>caches.match(asset)));
});
