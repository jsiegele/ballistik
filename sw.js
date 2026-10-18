// Offline-Cache für die App-Hülle. Version erhöhen, wenn sich Dateien ändern.
const CACHE = 'ballistik-v4';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'profiles.js', 'views.js', 'angle-camera.js',
  'core/ballistics.js', 'core/drag-tables.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
];

self.addEventListener('install', (e) => {
  self.skipWaiting(); // neue Version sofort aktivieren
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Netz zuerst (immer aktuell), Cache nur als Rückfall offline.
self.addEventListener('fetch', (e) => {
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request)),
  );
});
