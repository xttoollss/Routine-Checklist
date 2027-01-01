const C='rc-v1',F=['./','index.html','style.css','app.js','store.js','schedule.js','config.js','photos.js','logo.webp','krona-one.woff2',...['home','t1','t1-top','t2','t2-top','t3','t3-top','jetty','jetty-top','osbl','osbl-top','more1','more2','more3','more4'].map(n=>`img/${n}.webp`)],CDN='https://cdn.jsdelivr.net';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F)))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('rc-')&&x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
const stored=r=>caches.open(C).then(c=>c.match(r));
let slow=0;
self.addEventListener('fetch',e=>{const from=new URL(e.request.url).origin;if(e.request.method!=='GET'||![location.origin,CDN].includes(from))return;
 // Weak signal can hang without failing: after 3 s use the stored copy, then skip the wait for the next 10 s.
 // The CDN address holds a version number, so a stored copy is always right.
 let done=false;
 const net=()=>fetch(e.request,from===CDN?{}:{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(e.request,c))}return r}).finally(()=>{done=true});
 if(from===CDN){e.respondWith(stored(e.request).then(hit=>hit||net()));return}
 const n=net(),late=new Promise(r=>setTimeout(r,Date.now()-slow<1e4?0:3000)).then(()=>stored(e.request)).then(hit=>{if(!hit)return n;if(!done)slow=Date.now();return hit});
 e.respondWith(Promise.race([n.catch(()=>stored(e.request)),late]));e.waitUntil(n.catch(()=>{}))});
