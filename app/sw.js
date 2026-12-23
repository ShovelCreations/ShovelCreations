// Niche service worker: app shell offline, network-first API with cached fallback, cache-first art.
const V = 'niche-v34', SHELL = ['/app/', '/app/app.js', '/app/core.js', '/app/moves.js', '/app/yt.js', '/app/shovel.svg', '/app/app.css', '/app/manifest.webmanifest', '/app/icon.svg', '/app/icon-192.png', '/app/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'niche-art').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (u.origin === location.origin && (u.pathname.startsWith('/api/m/') || u.pathname === '/api/config' || u.pathname.startsWith('/api/share/'))) {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; }).catch(() => caches.match(r).then(m => m || new Response('{"error":"You look offline."}', { status: 503, headers: { 'content-type': 'application/json' } }))));
    return;
  }
  if (u.origin === location.origin && u.pathname.startsWith('/app/')) {
    if (r.mode === 'navigate') { e.respondWith(fetch(r).catch(() => caches.match('/app/'))); return; }
    e.respondWith(caches.match(r).then(m => { const f = fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; }).catch(() => m); return m || f; }));
    return;
  }
  if (r.destination === 'image' && /\.(jpg|jpeg|png|webp)$/i.test(u.pathname)) {
    e.respondWith(caches.open('niche-art').then(c => c.match(r).then(m => m || fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()).catch(() => {}); return res; }))));
  }
});
