// Atualização rápida do aplicativo instalado — 2026-12-16.
// Causa: o app instalado resumido não navega de novo e reg.update()
// só detecta sw.js novo; HTML novo com o mesmo sw.js passava
// despercebido e o tablet demorava a atualizar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

test('worker compara HTML do servidor com o cache ao ser perguntado', async () => {
  assert.match(sw, /map-music-shell-v9/);
  assert.match(sw, /message\.type === 'VERIFICAR_SHELL'/);
  assert.match(sw, /fetch\(APP_SHELL, \{ cache: 'no-store' \}\)/);

  const avisos = [];
  let etagServidor = '"v1"';
  const cache = new Map();
  const resposta = etag => ({
    ok: true,
    headers: { get: nome => nome === 'etag' ? etag : null },
    clone() { return resposta(etag); }
  });
  cache.set('/', resposta('"v1"'));
  const listeners = {};
  const ctx = {
    console, URL, Request, Response, Promise, setTimeout,
    caches: {
      open: async () => ({
        match: async chave => cache.get(chave),
        put: async (chave, res) => cache.set(chave, res),
        add: async () => {}
      }),
      keys: async () => [], delete: async () => true
    },
    fetch: async () => resposta(etagServidor),
    self: null
  };
  ctx.self = {
    location: { origin: 'https://map-music-eb8aa.web.app' },
    addEventListener: (nome, fn) => { listeners[nome] = fn; },
    skipWaiting: async () => {},
    clients: {
      claim: async () => {},
      matchAll: async () => [{ postMessage: msg => avisos.push(msg) }]
    },
    registration: { showNotification: async () => {} }
  };
  vm.createContext(ctx);
  vm.runInContext(sw, ctx);
  const perguntar = async () => {
    let espera;
    listeners.message({ data: { type: 'VERIFICAR_SHELL' },
      waitUntil: p => { espera = p; } });
    await espera;
  };
  await perguntar();
  assert.equal(avisos.length, 0, 'mesma versão não avisa');
  etagServidor = '"v2"';
  await perguntar();
  assert.deepEqual(avisos, [{ type: 'SHELL_ATUALIZADO' }]);
  assert.equal(cache.get('/').headers.get('etag'), '"v2"', 'cache já guarda a nova');
  await perguntar();
  assert.equal(avisos.length, 1, 'não repete o aviso sem mudança');
});

test('página confere ao abrir, voltar, online e periodicamente', () => {
  assert.match(html, /controlador\.postMessage\(\{ type: 'VERIFICAR_SHELL' \}\)/);
  assert.match(html, /window\.addEventListener\('online', checar\)/);
  assert.match(html, /window\.addEventListener\('pageshow', checar\)/);
  assert.match(html, /document\.visibilityState === 'visible'\) checar\(\);/);
  assert.match(html, /\}, 2 \* 60 \* 1000\);/);
});

test('reload só quando seguro: fora de show, sala, rascunho e edição', () => {
  const i = html.indexOf('function _mmSeguroRecarregar()');
  assert.ok(i > 0);
  const fn = html.slice(i, html.indexOf('navigator.serviceWorker.addEventListener', i));
  assert.match(fn, /performance-mode/);
  assert.match(fn, /window\._emSala/);
  assert.match(fn, /btn-save-vitro'\)[\s\S]*?classList\.contains\('dirty'\)/);
  assert.match(fn, /TEXTAREA.*INPUT.*isContentEditable/s);
  // Sem loop: guarda de 30s e pendência limpa antes de recarregar.
  assert.match(fn, /map_shell_reload_v1/);
  assert.match(fn, /Date\.now\(\) - ultimo < 30000/);
  assert.match(html, /setInterval\(function\(\) \{ window\._mmTentarRecarregarAtualizacao\(\); \}, 15000\)/);
  // Offline preservado: navegação continua saindo do cache na hora.
  assert.match(sw, /if \(isNavigation && cached\)/);
});
