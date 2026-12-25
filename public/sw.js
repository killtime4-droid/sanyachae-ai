/**
 * 산야채 AI Service Worker
 * - Static app shell & assets (HTML/JS/CSS/icons/manifest): Cache-First for instant offline launch
 * - AI API requests (/api/*, Gemini endpoints) & non-GET requests: Strictly Network-Only
 */

const CACHE_NAME = 'sanyachae-static-v14-plantsdb-1';
const APP_SHELL_URLS = ['./', './index.html', './manifest.json', './icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

function isAiOrDynamicApiRequest(url, method) {
  if (method !== 'GET') return true;
  if (url.pathname.startsWith('/api/')) return true;
  if (url.hostname.includes('generativelanguage.googleapis.com')) return true;
  return false;
}

function isStaticAppAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.includes('/assets/')) return true;
  if (APP_SHELL_URLS.includes(url.pathname)) return true;
  return /\.(?:js|css|svg|png|jpg|jpeg|webp|ico|woff2?|json)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 1. Strictly Network-Only for AI API & non-GET requests (never cached)
  if (isAiOrDynamicApiRequest(url, request.method)) {
    event.respondWith(fetch(request));
    return;
  }

  // 2. Skip cross-origin requests (e.g., Wikimedia/Wikipedia live lookups)
  if (url.origin !== self.location.origin) {
    return;
  }

  // 3. Offline plants DB: Network-First so regenerated plants_db.json reaches users,
  //    falling back to the cached copy in mountain dead zones (app also keeps it in IndexedDB).
  if (url.pathname.endsWith('/plants_db.json')) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const cloned = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
          }
          return networkResponse;
        })
        .catch(() => caches.match(request).then((cached) => cached || Response.error()))
    );
    return;
  }

  // 4. Cache-First for static assets (JS/CSS/icons/manifest)
  if (isStaticAppAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          return cached;
        }
        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const cloned = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // 5. Navigation requests: Network-First so new GitHub Pages deploys apply immediately,
  //    falling back to cached './index.html' when offline in mountain dead zones.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const cloned = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', cloned));
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match('./index.html').then((cached) => cached || caches.match('./'))
        )
    );
  }
});
