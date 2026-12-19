const APP_SHELL_VERSION = '__APP_SHELL_VERSION__';
const APP_SHELL_ASSETS = __APP_SHELL_ASSETS__;
const CACHE_PREFIX = 'mbaacc-app-shell-';
const CACHE_NAME = `${CACHE_PREFIX}${APP_SHELL_VERSION}`;
const APP_SHELL_SET = new Set(APP_SHELL_ASSETS);

function isBulkReleasePath(pathname) {
  return (
    pathname.startsWith('/releases/') ||
    pathname.includes('/chunks/') ||
    pathname.endsWith('/bundle-index.json') ||
    pathname === '/install-manifest.json'
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    console.info('[MBAACC offline SW] install: caching app shell', {
      version: APP_SHELL_VERSION,
      assetCount: APP_SHELL_ASSETS.length,
      cacheName: CACHE_NAME,
    });
    const cache = await caches.open(CACHE_NAME);
    try {
      await cache.addAll(APP_SHELL_ASSETS.map((path) => new Request(path, { cache: 'reload' })));
    } catch (error) {
      console.error('[MBAACC offline SW] install: app shell precache failed', {
        version: APP_SHELL_VERSION,
        errorName: error?.name,
        errorMessage: error?.message,
        stack: error?.stack,
        assets: APP_SHELL_ASSETS,
      });
      throw error;
    }
    console.info('[MBAACC offline SW] install: app shell cached', {
      version: APP_SHELL_VERSION,
      assetCount: APP_SHELL_ASSETS.length,
    });
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const stale = names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME);
    await Promise.all(stale.map((name) => caches.delete(name)));
    await self.clients.claim();
    console.info('[MBAACC offline SW] activate: ready', {
      version: APP_SHELL_VERSION,
      cacheName: CACHE_NAME,
      removedCaches: stale,
    });
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data ?? {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'GET_VERSION') {
    event.source?.postMessage({
      type: 'VERSION',
      version: APP_SHELL_VERSION,
      cacheName: CACHE_NAME,
      assets: APP_SHELL_ASSETS,
    });
  } else if (data.type === 'CLEAR_APP_SHELL_CACHE') {
    event.waitUntil(caches.delete(CACHE_NAME).then(() => {
      event.source?.postMessage({ type: 'APP_SHELL_CACHE_CLEARED', cacheName: CACHE_NAME });
    }));
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  if (isBulkReleasePath(url.pathname)) {
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const candidates = [url.pathname, '/game/index.html', '/index.html'];
      for (const candidate of candidates) {
        const cached = await cache.match(candidate);
        if (cached) {
          return cached;
        }
      }
      return fetch(request);
    })());
    return;
  }
  if (!APP_SHELL_SET.has(url.pathname)) {
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(url.pathname);
    if (cached) {
      return cached;
    }
    try {
      const response = await fetch(request);
      if (response.ok) {
        await cache.put(url.pathname, response.clone());
      }
      return response;
    } catch (error) {
      console.error('[MBAACC offline SW] fetch: app shell asset missing from cache and network', {
        path: url.pathname,
        errorName: error?.name,
        errorMessage: error?.message,
      });
      throw error;
    }
  })());
});
