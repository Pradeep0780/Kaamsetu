'use strict';
/* KAAMSETU service worker — offline app shell.
   Strategy: precache the static shell on install; navigations fall back to
   the cached landing page when the network is unavailable; same-origin
   static assets are served cache-first. Never caches API calls. */
const CACHE = 'kaamsetu-shell-v25';
const SHELL = [
  '/',
  '/index.html',
  '/dashboard.html',
  '/privacy.html',
  '/terms.html',
  '/manifest.webmanifest',
  '/assets/css/style.css',
  '/assets/js/lib.js',
  '/assets/js/voice.js',
  '/assets/js/i18n.js',
  '/assets/js/config.js',
  '/assets/js/core.js',
  '/assets/js/landing.js',
  '/assets/js/builder.js',
  '/assets/js/dashboard.js',
  '/assets/img/kaamsetu-mark.png',
  '/assets/img/kaamsetu-logo.png',
  '/assets/img/kaamsetu-favicon-64.png',
  '/assets/img/apple-touch-icon.png',
  '/assets/img/pwa-192.png',
  '/assets/img/pwa-512.png',
  '/assets/img/pwa-maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // let CDN/API traffic pass through untouched

  // Navigations: network-first, fall back to cache, then landing page
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match('/index.html')))
    );
    return;
  }

  // Same-origin static assets: cache-first, refresh in background
  if (/\.(css|js|png|webmanifest|json)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(hit => {
        const fetched = fetch(req).then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
          return res;
        }).catch(() => hit);
        return hit || fetched;
      })
    );
  }
});
