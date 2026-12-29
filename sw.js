// Good Arrows: use the latest version when online, the saved copy when not.
// VERSION and APP are filled in by tools/release.mjs.
const VERSION = '1936876a75';
const APP = ['css/fonts.css', 'css/app.css', 'js/dart-eye.js', 'js/core.js', 'js/board.js', 'js/checkouts.js', 'js/games/shared.js', 'js/players.js', 'js/games/several.js', 'js/games/list.js', 'js/games/match-play.js', 'js/games/cricket.js', 'js/games/killer.js', 'js/games/warm-up.js', 'js/games/lock-on.js', 'js/games/round-the-clock.js', 'js/games/checkout.js', 'js/games/ladder.js', 'js/games/barney.js', 'js/games/pressure.js', 'js/games/bobs-27.js', 'js/screens.js', 'js/camera-scoring.js', 'js/corrections.js', 'js/match-setup.js', 'js/tournament.js', 'js/progress.js', 'js/mates.js', 'js/session.js', 'js/your-board.js', 'js/goals-backup.js', 'js/home.js', 'js/settings.js', 'js/sound.js', 'js/app.js'];
const CACHE = 'good-arrows-app-' + VERSION, SOUNDS = 'good-arrows-audio';
const FILES = ['./', ...APP.map(f => `${f}?v=${VERSION}`), 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
const VOICE = ['audio/george.json', 'audio/george.mp3']; // nice to have, so the app doesn't wait for it
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => {
  caches.open(SOUNDS).then(async c => { for (const f of VOICE) if (!await c.match(f)) await c.add(f); }).catch(() => {});
  return self.skipWaiting();
})));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('good-arrows') && k !== CACHE && k !== SOUNDS).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const keep = (e, name, q) => { if (q.ok) { const copy = q.clone(); e.waitUntil(caches.open(name).then(c => c.put(e.request, copy))); } return q; };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.searchParams.has('live')) return; // a check that the real site can be reached
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const sound = u.pathname.includes('/audio/');
  if (sound || u.searchParams.has('v')) { // these never change under the same address, so the saved copy is always right
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(q => keep(e, sound ? SOUNDS : CACHE, q))));
    return;
  }
  e.respondWith(fetch(e.request).then(q => keep(e, CACHE, q)).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
