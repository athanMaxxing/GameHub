// Lets the app open without internet. The page itself always comes from the network when it can,
// so a new version shows up on the next visit; files in assets/ have a new name every build.
const CACHE = 'savepoint-app'
const PAGE = new URL('./', self.location).href

async function savePage(res) {
  const cache = await caches.open(CACHE)
  const html = await res.clone().text()
  const files = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => new URL(m[1], PAGE).href)
  const have = new Set((await cache.keys()).map((r) => r.url))
  await cache.addAll(files.filter((f) => !have.has(f)))
  await cache.put(PAGE, res)
  return files
}

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(fetch(PAGE, { cache: 'no-cache' }).then((r) => r.ok && savePage(r)))
})
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(PAGE)) return
  if (request.mode === 'navigate') {
    e.respondWith(
      fetch(request).then(
        (res) => {
          if (res.ok) e.waitUntil(savePage(res.clone()).catch(() => {}))
          return res
        },
        async () => (await caches.match(PAGE)) ?? Response.error(),
      ),
    )
  } else if (url.pathname.includes('/assets/')) {
    e.respondWith(
      caches.match(request).then((hit) => hit ?? fetch(request).then((res) => {
        if (res.ok) {
          const copy = res.clone()
          e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)))
        }
        return res
      })),
    )
  }
})
