'use strict';
// Mở được khi mất mạng: luôn thử bản mới trước, không có mạng thì dùng bản đã lưu.
const CACHE = 'studyclock-2';
const SHELL = ['./', 'index.html', 'style.css', 'i18n.js', 'stats.js', 'ambient.js', 'music.js', 'app.js', 'manifest.json',
  'fonts/digits.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];
const urls = new Set(SHELL.map(p => new URL(p, self.registration.scope).href));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(p => new Request(p, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('studyclock-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const { request } = e; if (request.method !== 'GET') return;
  const url = new URL(request.url); url.search = url.hash = '';
  if (urls.has(url.href)) {
    e.respondWith(fetch(request, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(url.href, copy))); }
      return res;
    }).catch(async err => { const hit = await caches.match(url.href); if (hit) return hit; throw err; }));
  } else if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(request).then(hit => hit || fetch(request).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(request, copy))); }
      return res;
    })));
  }
});
