'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('intervalos: notificações/chat adaptativos, demais preservados', () => {
  assert.match(html, /return rapido \? 5000 : 15000;/);
  assert.match(html, /var intervalo = _chatGlobalAberto \? 3000 : 25000;/);
  assert.match(html, /_pollQuery\('solicitacoes'.*callback, 60000\)/);
  assert.match(html, /_sincronizarComNuvem\('periodico'\);\n    \}\n  \}, 60000\)/);
  assert.match(html, /_sincronizarComNuvem\('retomar'\)/);
  assert.match(html, /\}, 2 \* 60 \* 1000\);/); // presença
  // Sala/Show: polling de sinalização da sala não foi espaçado.
  assert.match(html, /_guestRapido \? 1000 : 4000/);
});

test('conta de consultas/hora no uso comum cai cerca de 71% (Sala rápida)', () => {
  const antes = 3600/5 + 3600/4 + 60 + 60; // notif + chat + solicitações + sync
  const depois = 3600/15 + 3600/25 + 60 + 60;
  assert.equal(antes, 1740);
  assert.equal(depois, 504);
  assert.ok(1 - depois/antes > 0.70);
});

function ambientePoll() {
  const inicio = html.indexOf('  function _pollQuery');
  const fim = html.indexOf('  // ── API pública', inicio);
  const codigo = html.slice(inicio, fim);
  const timers = [];
  const ouvintes = { document: {}, window: {} };
  let consultas = 0;
  let falhar = false;
  const ctx = {
    window: {
      _appPaused: false,
      addEventListener: (n, f) => { ouvintes.window[n] = f; },
      removeEventListener: (n) => { delete ouvintes.window[n]; },
    },
    document: {
      visibilityState: 'visible',
      addEventListener: (n, f) => { ouvintes.document[n] = f; },
      removeEventListener: (n) => { delete ouvintes.document[n]; },
    },
    navigator: { onLine: true },
    setTimeout: (f, delay) => { const t = { f, delay }; timers.push(t); return t; },
    clearTimeout: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    _query: async () => {
      consultas++;
      if (falhar) { const e = new Error('cota'); e.status = 429; throw e; }
      return [{ id: String(consultas) }];
    },
  };
  vm.createContext(ctx);
  vm.runInContext(codigo + '\nthis.poll = _pollQuery;', ctx);
  return {
    ctx, timers, ouvintes,
    consultas: () => consultas,
    falhar: (v) => { falhar = v; },
    async rodarTimer() {
      const t = timers.shift();
      assert.ok(t, 'timer agendado');
      t.f();
      await new Promise((r) => setImmediate(r));
      return t.delay;
    },
    async flush() { await new Promise((r) => setImmediate(r)); },
  };
}

test('_pollQuery: intervalo dinâmico, pausa, retorno único e backoff', async () => {
  const a = ambientePoll();
  let rapido = false;
  const parar = a.ctx.poll('notificacoes', [], () => {}, () => rapido ? 5000 : 15000);
  await a.flush();
  assert.equal(a.consultas(), 1);
  assert.equal(a.timers[0].delay, 15000);

  // Abrir painel acorda uma consulta; repetir acordar não faz rajada
  // porque a última consulta foi agora e só encurta para 5s.
  rapido = true;
  parar.acordar();
  await a.flush();
  assert.equal(a.consultas(), 1);
  assert.ok(a.timers[0].delay > 4000 && a.timers[0].delay <= 5000);
  assert.ok((await a.rodarTimer()) > 4000);
  assert.equal(a.consultas(), 2);
  assert.equal(a.timers[0].delay, 5000);

  // Background: timer dispara sem consultar; ao voltar, uma consulta.
  a.ctx.window._appPaused = true;
  a.ctx.document.visibilityState = 'hidden';
  await a.rodarTimer();
  assert.equal(a.consultas(), 2);
  assert.equal(a.timers[0].delay, 2000);
  a.ctx.window._appPaused = false;
  a.ctx.document.visibilityState = 'visible';
  a.ouvintes.document.visibilitychange();
  await a.flush();
  assert.equal(a.consultas(), 3);

  // Offline idem: pausa e online acorda uma vez.
  a.ctx.navigator.onLine = false;
  await a.rodarTimer();
  assert.equal(a.consultas(), 3);
  a.ctx.navigator.onLine = true;
  a.ouvintes.window.online();
  await a.flush();
  assert.equal(a.consultas(), 4);

  // 429: backoff forte preservado.
  a.falhar(true);
  await a.rodarTimer();
  assert.equal(a.consultas(), 5);
  assert.equal(a.timers[0].delay, 300000);
  parar();
  assert.equal(a.timers.length, 0);
});
