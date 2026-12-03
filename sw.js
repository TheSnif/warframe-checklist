// Service worker: app shell works offline; live API falls back to the last saved response.
const VERSION = 'wfchk-v19';
const SHELL = ['./', './index.html', './mobile.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png'];

self.addEventListener('install', e => {
  // cache:'reload' skips the browser's HTTP cache so a new version gets fresh files
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'wfchk-api' && k !== 'wfchk-fonts').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Update check: always go straight to the network
  if (url.searchParams.has('nosw')) return;

  // Live world state, market prices and wiki bonus values: network first, last good response when offline
  if (url.hostname === 'api.warframestat.us' || url.hostname === 'api.tenno.tools' || url.hostname === 'raw.githubusercontent.com' || url.hostname === 'wiki.warframe.com') {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open('wfchk-api').then(c => c.put(req.url, copy)); }
      return res;
    }).catch(() => caches.match(req.url).then(r => r || Response.error())));
    return;
  }

  // Google Fonts (only when a custom font is chosen): cache first, they never change
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open('wfchk-fonts').then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }

  // App files: serve from cache immediately, refresh in the background
  if (url.origin === self.location.origin) {
    e.respondWith(caches.open(VERSION).then(async c => {
      const cached = await c.match(req, {ignoreSearch: true});
      const net = fetch(url.href, {cache: 'no-cache'})
        .then(res => { if (res.ok) c.put(req, res.clone()); return res; })
        .catch(() => cached || Response.error());
      return cached || net;
    }));
  }
});

// Clicking a notification focuses (or opens) the app
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => {
    const w = list.find(c => 'focus' in c);
    return w ? w.focus() : self.clients.openWindow('./');
  }));
});
