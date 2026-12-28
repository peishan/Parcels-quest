const CACHE = 'parcel-quest-v22-shell';
const APP_SHELL = ['./', './index.html', './css/style.css', './js/version.js', './js/pwa.js', './js/requests.js', './js/images.js', './js/imagesview.js', './js/nujest.js', './js/nujestview.js', './js/requestsview.js', './apple-touch-icon.png', './icon-maskable-192.png', './icon-maskable-512.png', './js/model.js', './js/backup.js', './js/parse.js', './js/reminders.js', './js/quests.js', './js/seed.js', './js/app.js', './js/importer.js', './js/today.js', './js/collect.js', './js/etaqueue.js', './js/restore.js', './js/sync.js', './js/games.js', './js/rpg.js', './js/shell.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', event => {
  // one file at a time and a Set (addAll rejects duplicates and fails the whole install if any one file is missing)
  event.waitUntil(caches.open(CACHE).then(cache => Promise.all([...new Set(APP_SHELL)].map(u => cache.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request).then(response => {
      // a 404/500 from the host (site down, repo moved) must never replace the saved copy: keep serving what we have
      if (!response || !response.ok) return caches.match(event.request).then(r => r || (event.request.mode === 'navigate' ? caches.match('./index.html') : null)).then(r => r || response);
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(event.request, copy)).catch(()=>{});
      return response;
    }).catch(() => caches.match(event.request).then(r => r || caches.match('./index.html')))
  );
});
