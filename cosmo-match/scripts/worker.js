// The build replaces the manifest and version with hashed local resources.
const paths = __FILES__
const version = __VERSION__
const scope = self.registration.scope
const prefix = 'cosmo-match:' + scope + ':'
const cacheName = prefix + version
const index = new URL('index.html',scope).href

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(
    paths.map(path=>new Request(new URL(path,scope),{cache:'reload'}))
  )).then(()=>self.skipWaiting()))
})
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(key=>key.startsWith(prefix)&&key!==cacheName).map(key=>caches.delete(key))
  )).then(()=>self.clients.claim()))
})
self.addEventListener('fetch',event=>{
  const {request}=event
  if(request.method!=='GET'||!request.url.startsWith(scope))return
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).catch(async()=>await (await caches.open(cacheName)).match(index)||Response.error()))
    return
  }
  event.respondWith(caches.open(cacheName).then(async cache=>await cache.match(request,{ignoreSearch:true,ignoreVary:true})||fetch(request)))
})
