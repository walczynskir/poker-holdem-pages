// Classic service worker helper. Only intercept manifests listed by this game.
self.createGameManifestHandler = function (cacheName, files) {
  const scope = self.registration.scope;
  const keys = new Set(files.filter(file => file.endsWith('.webmanifest'))
    .map(file => new URL(file, scope).href));

  async function load(request, key) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(request, { cache: 'no-store', signal: controller.signal });
      if (response.status !== 200 || response.redirected) throw Error('Manifest unavailable');
      const data = await response.clone().json();
      if (![data?.name || data?.short_name, data?.start_url, data?.display]
        .every(value => typeof value === 'string' && value.trim())) {
        throw Error('Incomplete manifest');
      }
      // An unavailable or full cache must not invalidate a successful fetch.
      try {
        const cache = await caches.open(cacheName);
        await cache.put(key, response.clone());
      } catch { /* The previous offline copy is still usable. */ }
      return response;
    } catch {
      const cache = await caches.open(cacheName);
      return await cache.match(key, { ignoreVary: true }) || Response.error();
    } finally {
      clearTimeout(timeout);
    }
  }

  return function handleManifest(event) {
    const { request } = event;
    if (request.method !== 'GET') return false;
    const url = new URL(request.url);
    url.search = '';
    url.hash = '';
    if (!keys.has(url.href)) return false;
    event.respondWith(load(request, url.href));
    return true;
  };
};

// Shared by the games' classic workers. An explicit restart is handled by the
// waiting worker, so only a fully installed release can accept the request.
self.addEventListener('message', event => {
  if (event.data !== 'game-update-restart' || !event.ports[0]) return;
  const reply = result => event.ports[0].postMessage(result);
  event.waitUntil((async () => {
    const scope = self.registration.scope;
    if (self.registration.waiting !== self.serviceWorker ||
        event.source?.type !== 'window' || !event.source.url.startsWith(scope)) return reply('rejected');
    // A waiting worker has no controlled clients yet. Ignore sibling games
    // under the same origin, but include hidden tabs and installed app windows.
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.some(client => client.id !== event.source.id && client.url.startsWith(scope))) {
      return reply('busy');
    }
    await self.skipWaiting();
    reply('accepted');
  })().catch(() => reply('rejected')));
});
