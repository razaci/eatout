const cacheName='eatout-shell-v2-1'
const shell=['./index.html','./app.js','./menu.js','./extras.js','./icon.svg','./app.webmanifest']
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll(shell.map(path=>new Request(path,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('eatout-shell-')&&k!==cacheName)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET'||url.origin!==location.origin)return
 const target=e.request.mode==='navigate'&&url.pathname===new URL('./',location.href).pathname?'./index.html':e.request
 e.respondWith(caches.open(cacheName).then(async c=>(await c.match(target,{ignoreSearch:true}))||fetch(e.request)))
})
