// Offline-Cache für die App-Hülle. Version erhöhen, wenn sich Dateien ändern.
const CACHE = 'ballistik-v12';
const FILES = [
  './', 'index.html', 'style.css', 'views.css', 'app.js', 'store.js', 'ui.js', 'share.js', 'weather.js', 'loads.js', 'rifles.js', 'angle-camera.js',
  'core/ballistics.js', 'core/drag-tables.js', 'core/hit-probability.js', 'core/target.js', 'core/confirm.js', 'core/bullet.js',
  'views/shot.js', 'views/path.js', 'views/chart.js', 'views/range-card.js', 'views/reticle.js', 'views/range.js', 'views/profiles.js', 'views/profile-picker.js', 'views/profile-info.js', 'views/profile-form.js', 'views/weight.js', 'views/basis.js', 'views/rifles.js', 'views/simple.js', 'views/setup.js', 'views/check.js', 'views/backup.js', 'views/settings.js',
  'fonts/barlow-500.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-700.woff2',
  'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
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
  if (new URL(e.request.url).origin !== location.origin) return; // Wetterdaten nie aus dem Cache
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
