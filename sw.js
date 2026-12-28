// Good Arrows: use the latest version when online, the saved copy when not.
const CACHE = 'good-arrows-v1';
const FILES = ['./', 'camera.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
const VOICE = ['audio/george.json', 'audio/george.mp3']; // nice to have, so the app doesn't wait for it
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES).then(() => { c.addAll(VOICE).catch(() => {}); })).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.url.includes('?live=')) return; // a check that the real site can be reached
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.url.includes('/audio/')) { // big and never change (give a new recording a new name), so use the saved copy first
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(q => { if (q.ok) { const copy = q.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return q; })));
    return;
  }
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
