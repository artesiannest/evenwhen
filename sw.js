const CACHE='even-when-v17';
const files=['./','./index.html','./admin/index.html','./admin/','./style.css?v=17','./app.js?v=17','./daily-content.js?v=17','./config.js?v=17','./assets/nest.png','./assets/nest-giving-flowers.png','./assets/nela.png','./assets/bouquet.png','./assets/icon.png','./manifest.json'];
const shellURLs=new Set(files.map(f=>new URL(f,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(files.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(x=>x.startsWith('even-when-v')&&x!==CACHE).map(x=>caches.delete(x)));await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!shellURLs.has(e.request.url))return;
 e.respondWith((async()=>{try{return await fetch(e.request,{cache:'no-store'})}catch(err){const cached=await caches.open(CACHE).then(c=>c.match(e.request));if(cached)return cached;throw err}})());
});
