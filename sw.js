/* Map Music Pro — PWA service worker
 *
 * Estratégia de cache: navegação/HTML sai do cache na hora (a abertura
 * não pode esperar a rede nem mostrar o branco do sistema) e atualiza em
 * segundo plano; se o HTML mudou, a página recarrega uma vez ainda no
 * splash. Manifest e ícones seguem network-first.
 * Dados e APIs do Firebase não passam por aqui (só GET da mesma origem).
 */
const CACHE_NAME = 'map-music-shell-v9';
const RUNTIME_CACHE = 'map-music-runtime-v1';
// Esperar a rede antes de pintar era a piscada branca restante: mesmo
// com prazo curto, o sistema segurava a tela branca até o HTML chegar.
// Com shell em cache, ele pinta imediatamente e a rede só atualiza atrás.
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
  // Pad Motion: arquivo grande carregado sob demanda; depois do
  // primeiro uso online fica no cache de runtime e toca offline.
  const isMotionPad = url.origin === self.location.origin
    && url.pathname === '/pads/motion.js';
  if (!isNavigation && !isPwaAsset && !isCdnLib && !isMotionPad) return;

  event.respondWith((async () => {
    const cache = await caches.open((isCdnLib || isMotionPad) ? RUNTIME_CACHE : CACHE_NAME);
    const cacheKey = isNavigation ? APP_SHELL : request;
    const cached = await cache.match(cacheKey);
    const assinatura = (res) => res && (
      res.headers.get('etag')
      || ((res.headers.get('last-modified') || '') + '/' + (res.headers.get('content-length') || ''))
    );
    const network = fetch(request, isNavigation ? { cache: 'no-store' } : undefined).then(async (fresh) => {
      if (fresh && (fresh.ok || fresh.type === 'opaque')) {
        const antes = assinatura(cached);
        const depois = assinatura(fresh);
        try { await cache.put(cacheKey, fresh.clone()); } catch (_) {}
        // HTML novo já gravado: avisa a página para recarregar uma vez
        // ainda no splash, sem prender ninguém na versão anterior.
        if (isNavigation && cached && antes && depois && antes !== depois) {
          // O cliente da navegação pode vir vazio na navegação em
          // alguns navegadores — avisar só esse cliente deixava o tablet
          // preso na versão antiga (seções espremidas da grade morta).
          // Avisar todas as janelas do app; cada página decide se pode
          // recarregar (nunca em show/sala/editando).
          const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
          for (const janela of janelas) janela.postMessage({ type: 'SHELL_ATUALIZADO' });
        }
      }
      return fresh;
    });
    if (isNavigation && cached) {
      // Abertura instantânea do cache; rede atualiza em segundo plano.
      event.waitUntil(network.catch(() => {}));
      return cached;
    }
    if (isCdnLib || isMotionPad) {
      // Stale-while-revalidate: responde do cache e atualiza atrás.
      if (cached) {
        event.waitUntil(network.catch(() => {}));
        return cached;
      }
      return network;
    }
    try {
      return await network;
    } catch (_) {
      if (cached) return cached;
      if (isNavigation) {
        // Nem offline sem cache pode nascer branco.
        return new Response(
          '<!DOCTYPE html><html lang="pt-BR" style="background:#06060c;color:#fff">'
          + '<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
          + '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;'
          + 'background:#06060c;font-family:-apple-system,sans-serif;text-align:center;padding:32px">'
          + '<p>Você está offline. Conecte-se à internet para abrir o Map Music Pro.</p></body></html>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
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
// O app instalado pode ficar aberto/resumido por horas sem nova
// navegação: reg.update() sozinho não detecta HTML novo quando o
// sw.js não mudou. A página pede esta verificação ao abrir, voltar,
// ficar online e periodicamente; se o HTML do servidor mudou, o
// cache é atualizado e as janelas são avisadas (cada uma só recarrega
// quando é seguro: fora de show/sala/rascunho).
async function verificarShell() {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(APP_SHELL);
  const assinatura = (res) => res && (
    res.headers.get('etag')
    || ((res.headers.get('last-modified') || '') + '/' + (res.headers.get('content-length') || ''))
  );
  const fresh = await fetch(APP_SHELL, { cache: 'no-store' });
  if (!fresh || !fresh.ok) return;
  const antes = assinatura(cached);
  const depois = assinatura(fresh);
  await cache.put(APP_SHELL, fresh.clone());
  if (cached && antes && depois && antes !== depois) {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const janela of janelas) janela.postMessage({ type: 'SHELL_ATUALIZADO' });
  }
}

self.addEventListener('message', (event) => {
  const message = event.data || {};
  if (message.type === 'VERIFICAR_SHELL') {
    event.waitUntil(verificarShell().catch(() => {}));
    return;
  }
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
