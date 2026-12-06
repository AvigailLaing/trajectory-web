// Trajectory service worker. Hand-written, no dependencies.
// Bump VERSION to invalidate old caches on deploy.
const VERSION = 'v2';
const STATIC = 'trajectory-static-' + VERSION;
const SHELL = 'trajectory-shell-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL).then((c) => c.addAll(['/', '/index.html', '/manifest.webmanifest', '/icon.svg'])).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== STATIC && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // never cache the API

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Only the app shell is cached as /index.html; static pages (privacy.html etc.) are cached under their own URL.
          const isStaticPage = /\.html$/.test(url.pathname) && url.pathname !== '/index.html';
          const copy = res.clone();
          const lastSeg = url.pathname.split('/').pop() || '';
          const isHtml = (res.headers.get('content-type') || '').includes('text/html');
          // Never let an error page, a JSON blob or a file URL become the offline shell.
          if (res.ok && isHtml && (isStaticPage || !lastSeg.includes('.'))) caches.open(SHELL).then((c) => c.put(isStaticPage ? req : '/index.html', copy));
          return res;
        })
        .catch(() =>
          caches.match(req).then((r) => r || (/\.html$/.test(url.pathname) && url.pathname !== '/index.html' ? undefined : caches.match('/index.html').then((x) => x || caches.match('/'))))
        )
    );
    return;
  }

  const isStatic =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/fonts/') ||
    /\.(?:png|svg|webmanifest|woff2?|ico)$/.test(url.pathname);
  if (!isStatic) return;

  const hashed = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fonts/');
  const refresh = () =>
    fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(STATIC).then((c) => c.put(req, copy));
      }
      return res;
    });

  if (hashed) {
    // Hashed or never-changing files: cache first.
    event.respondWith(caches.match(req).then((hit) => hit || refresh()));
  } else {
    // /icon.svg, /manifest.webmanifest and friends: serve the cache, refresh behind it.
    event.respondWith(
      caches.match(req).then((hit) => {
        const net = refresh();
        if (hit) {
          net.catch(() => {});
          return hit;
        }
        return net;
      })
    );
  }
});
