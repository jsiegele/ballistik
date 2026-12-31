// Die App startet immer vom Gerät, auch bei schwachem Netz. Neue Dateien kommen nur an, wenn CACHE erhöht wird.
const CACHE = 'ballistik-v20';
const FILES = [
  './', 'index.html', 'style.css', 'views.css', 'app.js', 'store.js', 'ui.js', 'share.js', 'weather.js', 'loads.js', 'rifles.js', 'angle-camera.js', 'dial-link.js',
  'core/ballistics.js', 'core/drag-tables.js', 'core/hit-probability.js', 'core/target.js', 'core/confirm.js', 'core/bullet.js', 'core/dial.js',
  'views/shot.js', 'views/path.js', 'views/chart.js', 'views/range-card.js', 'views/reticle.js', 'views/range.js', 'views/profiles.js', 'views/profile-picker.js', 'views/profile-info.js', 'views/profile-form.js', 'views/weight.js', 'views/basis.js', 'views/rifles.js', 'views/simple.js', 'views/setup.js', 'views/check.js', 'views/backup.js', 'views/settings.js', 'views/about.js', 'views/terms.js', 'views/offline.js', 'views/dial.js',
  'fonts/barlow-500.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-700.woff2',
  'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-apple.png', 'icon-512.png', 'licenses.txt',
];

self.addEventListener('install', (e) => {
  self.skipWaiting(); // neue Version sofort aktivieren
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ballistik-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (new URL(e.request.url).origin !== location.origin) return; // Wetterdaten nie aus dem Cache
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
