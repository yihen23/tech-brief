// Keeps a copy of the site on the phone, so the last brief opens without a connection.
const CACHE = 'tech-brief-2'
const PATIENCE = 5000
const FILES = ['./', 'app.js', 'brief.js', 'store.js', 'summary.js', 'style.css', 'manifest.webmanifest', 'data/news.json', 'fonts/inter-tight-latin-wght-normal.woff2', 'icons/icon-180.png', 'icons/icon-192.png']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(name => name.startsWith('tech-brief-') && name !== CACHE).map(name => caches.delete(name))))
    .then(() => self.clients.claim()))
})

// The network comes first so news is never old by accident. The copy steps in when the network fails or stalls.
self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  const fromNetwork = fetch(request).then(async response => {
    if (response.ok) await (await caches.open(CACHE)).put(request, response.clone())
    return response
  })
  const copy = () => caches.match(request, { ignoreSearch: true })
  const slow = new Promise(resolve => setTimeout(resolve, PATIENCE)).then(copy).then(found => found ?? fromNetwork)
  event.waitUntil(fromNetwork.catch(() => {}))
  event.respondWith(Promise.race([fromNetwork, slow]).catch(async () => (await copy()) ?? Response.error()))
})
