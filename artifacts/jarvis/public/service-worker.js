const CACHE_NAME = 'haean-cache-v10';
const STATIC_ASSETS = ['/favicon.svg', '/manifest.webmanifest', '/opengraph.jpg'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API or service-worker itself
  if (url.pathname.startsWith('/api') || url.pathname === '/service-worker.js') {
    return;
  }

  // Network-first for HTML/navigation so new deploys take effect immediately
  const isHtml =
    req.mode === 'navigate' ||
    req.headers.get('accept')?.includes('text/html');

  if (isHtml) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('/')))
    );
    return;
  }

  // Cache-first for hashed/static assets
  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
    )
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

// Notification click → focus existing client or open new one
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // If targetUrl is external, open in new tab
      let isExternal = false;
      try {
        const u = new URL(targetUrl, self.location.origin);
        isExternal = u.origin !== self.location.origin;
      } catch {
        isExternal = /^https?:\/\//i.test(targetUrl);
      }
      if (isExternal) {
        await self.clients.openWindow(targetUrl);
        return;
      }
      // Same-origin: focus existing app window if present
      for (const client of allClients) {
        if ('focus' in client) {
          try {
            await client.focus();
            if ('navigate' in client) {
              await client.navigate(targetUrl).catch(() => {});
            }
            return;
          } catch {
            /* ignore and fall through */
          }
        }
      }
      await self.clients.openWindow(targetUrl);
    })()
  );
});

// Web Push — VAPID server now active. Receives JSON payload from /api/push/test
// and any future server-fanned events.
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'HAEAN OS', body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || 'HAEAN OS';
  const options = {
    body: payload.body || '',
    icon: payload.icon || '/favicon.svg',
    badge: payload.badge || '/favicon.svg',
    tag: payload.tag || 'haean-default',
    data: { url: payload.url || '/' },
    renotify: true,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
