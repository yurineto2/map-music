/* Map Music Pro — PWA service worker
 *
 * Estratégia de cache: network-first para navegação/HTML e para os arquivos
 * da própria PWA (manifest e ícones). O app publica correções com frequência,
 * então a versão nova sempre vem da rede quando há conexão; o cache é só
 * reserva offline e nunca prende o usuário numa versão antiga.
 * Dados e APIs do Firebase não passam por aqui (só GET da mesma origem).
 */
const CACHE_NAME = 'map-music-shell-v6';
const RUNTIME_CACHE = 'map-music-runtime-v1';
// Rede lenta (igreja/palco) não pode prender a abertura nem deixar a tela
// de abertura do sistema esperando: passado o prazo curto, serve o shell
// em cache (splash escuro pinta na hora) e atualiza em segundo plano.
const NETWORK_TIMEOUT_MS = 1200;
const APP_SHELL = '/';
const PWA_ASSETS = [
  '/',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/icon-maskable-512.png'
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
        .filter((key) => (key.startsWith('map-music-shell-') && key !== CACHE_NAME) || (key.startsWith('map-music-runtime-') && key !== RUNTIME_CACHE))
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
  // Bibliotecas de importação (PDF/DOC), QR e leitura de QR do CDN:
  // cache de runtime para funcionar offline depois do primeiro uso online.
  const isCdnLib = url.origin === 'https://cdnjs.cloudflare.com'
    || url.origin === 'https://cdn.jsdelivr.net';
  if (!isNavigation && !isPwaAsset && !isCdnLib) return;

  event.respondWith((async () => {
    const cache = await caches.open(isCdnLib ? RUNTIME_CACHE : CACHE_NAME);
    const cacheKey = isNavigation ? APP_SHELL : request;
    const network = fetch(request, isNavigation ? { cache: 'no-store' } : undefined).then(async (fresh) => {
      if (fresh && (fresh.ok || fresh.type === 'opaque')) {
        try { await cache.put(cacheKey, fresh.clone()); } catch (_) {}
      }
      return fresh;
    });
    if (isCdnLib) {
      // Stale-while-revalidate: responde do cache e atualiza atrás.
      const cachedLib = await cache.match(request);
      if (cachedLib) {
        event.waitUntil(network.catch(() => {}));
        return cachedLib;
      }
      return network;
    }
    try {
      // Network-first com prazo: versão nova quando a rede responde;
      // shell em cache quando a rede está lenta ou caiu.
      return await Promise.race([
        network,
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS))
      ]);
    } catch (_) {
      const cached = await cache.match(cacheKey);
      if (cached) {
        // Atualiza o cache em segundo plano para a próxima abertura.
        event.waitUntil(network.catch(() => {}));
        return cached;
      }
      // Sem cache: espera a rede de verdade antes de desistir.
      try {
        return await network;
      } catch (__) {
        if (isNavigation) {
          return new Response(
            'Você está offline. Conecte-se à internet para abrir o Map Music Pro.',
            { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
          );
        }
        throw __;
      }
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
        // Chat: avisa a página aberta para abrir na mensagem, sem recarregar.
        const params = new URL(target).searchParams;
        if (params.get('destino') === 'chat' && 'postMessage' in client) {
          client.postMessage({ type: 'ABRIR_CHAT', msgId: params.get('msg') || '' });
          return;
        }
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
    tag: message.tag || 'map-music-local',
    data: { url: message.url || '/?destino=calendario' }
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
