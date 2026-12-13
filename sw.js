/* Map Music Pro — PWA service worker
 *
 * Estratégia de cache: network-first para navegação/HTML e para os arquivos
 * da própria PWA (manifest e ícones). O app publica correções com frequência,
 * então a versão nova sempre vem da rede quando há conexão; o cache é só
 * reserva offline e nunca prende o usuário numa versão antiga.
 * Dados e APIs do Firebase não passam por aqui (só GET da mesma origem).
 */
const CACHE_NAME = 'map-music-shell-v2';
const APP_SHELL = '/';
const PWA_ASSETS = [
  '/',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Pré-cache tolerante: um asset que falhar não bloqueia a instalação.
    await Promise.allSettled(
      PWA_ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })))
    );
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith('map-music-shell-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isNavigation = request.mode === 'navigate';
  const isPwaAsset = url.origin === self.location.origin && PWA_ASSETS.includes(url.pathname);
  if (!isNavigation && !isPwaAsset) return;

  event.respondWith((async () => {
    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(isNavigation ? APP_SHELL : request, fresh.clone());
      }
      return fresh;
    } catch (_) {
      const cached = await caches.match(isNavigation ? APP_SHELL : request);
      if (cached) return cached;
      if (isNavigation) {
        return new Response(
          'Você está offline. Conecte-se à internet para abrir o Map Music Pro.',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
        );
      }
      throw _;
    }
  })());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = {
      title: 'Map Music Pro',
      body: event.data ? event.data.text() : 'Você tem uma nova notificação.'
    };
  }
  event.waitUntil(self.registration.showNotification(data.title || 'Map Music Pro', {
    body: data.body || 'Você tem uma nova notificação.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || 'map-music-notification',
    data: { url: data.url || '/' }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(
    (event.notification.data && event.notification.data.url) || '/',
    self.location.origin
  ).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});

// Timers locais são best-effort: o sistema pode suspender o worker antes do horário.
// Para garantia de entrega em segundo plano é necessário push agendado por servidor.
self.addEventListener('message', (event) => {
  const message = event.data || {};
  if (message.type !== 'AGENDAR_NOTIF') return;
  const delay = Number(message.timestamp) - Date.now();
  const options = {
    body: message.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: message.tag || 'map-music-local'
  };
  if (delay <= 0) {
    event.waitUntil(self.registration.showNotification(message.title || 'Map Music Pro', options));
    return;
  }
  if (delay < 2147480000) {
    const title = message.title || 'Map Music Pro';
    setTimeout(() => {
      self.registration.showNotification(title, options).catch(() => {});
    }, delay);
  }
});
