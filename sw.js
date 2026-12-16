const CACHE="poematic-a005f3ba1eb91e", ASSETS=["abilities.webp","app.js","cinzel-latin-ext.woff2","cinzel-latin.woff2","cinzel-license.txt","icons-license.txt","index.html","inter-latin-ext.woff2","inter-latin.woff2","inter-license.txt","manifest.webmanifest","oracle.webp","pm-192.png","pm-512.png","pm.svg","styles.css"];
// A new release waits for the previous windows to close. No requests to external hosts.
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS))))
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const id of await caches.keys())
        if (id.startsWith('poematic-') && id !== CACHE) await caches.delete(id)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return
  const relative = e.request.url.slice(self.registration.scope.length)
  if (relative.split(/[/?#]/, 1)[0] === 'showcase') return
  const file =
    e.request.mode === 'navigate' ? 'index.html' : e.request.url.slice(self.registration.scope.length)
  if (ASSETS.includes(file))
    e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(file)) || fetch(e.request)))
})
