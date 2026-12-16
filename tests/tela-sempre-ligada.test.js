const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('// ─── TELA SEMPRE LIGADA'),
                         html.indexOf("window.addEventListener('load'", html.indexOf('// ─── TELA SEMPRE LIGADA')));

test('tela ligada é do app aberto, não só do show/sala', () => {
  // ativa na abertura e ao entrar no app
  assert.match(html, /Tela sempre ligada enquanto o app estiver aberto e visível\.\s*ativarWakeLock\(\);/);
  assert.match(html, /function _mostrarApp\(\) \{[\s\S]*?ativarWakeLock\(\);/);
  // sair do show/sala não solta mais a tela
  assert.doesNotMatch(html, /liberarWakeLock/);
  assert.doesNotMatch(html, /_redeWakeLock/);
  // visibilidade não exige performance-mode nem sala
  assert.doesNotMatch(bloco, /performance-mode|_emSala/);
});

test('ocultar solta, voltar readquire, revogação do sistema readquire', () => {
  assert.match(bloco, /if \(_wakeLockVisivel\(\)\) ativarWakeLock\(\);\s*else _suspenderWakeLock\(\);/);
  assert.match(bloco, /window\.addEventListener\('pagehide', _suspenderWakeLock\);/);
  assert.match(bloco, /lock\.addEventListener\('release', function\(\) \{[\s\S]*?_agendarReativacaoWakeLock\(\);/);
  // pedido que resolve já oculto é solto na hora
  assert.match(bloco, /if \(!_wakeLockVisivel\(\)\) \{ lock\.release\(\)/);
});

test('implementação única, sem código morto do fallback antigo', () => {
  assert.doesNotMatch(html, /_audioWakeLock|_wakeLockTimer|_ativarTimerWakeLock|_ativarAudioWakeLock/);
  assert.equal((html.match(/function ativarWakeLock\(\)/g) || []).length, 1);
  // fallback iOS mantido: vídeo silencioso em loop, destrava no primeiro gesto
  assert.match(bloco, /_noSleepVideo\.loop = true;/);
  assert.match(bloco, /_noSleepVideo\.muted = true;/);
  assert.match(bloco, /setAttribute\('muted', ''\)/);
  assert.match(bloco, /setAttribute\('playsinline', ''\)/);
  // sem pedido duplicado
  assert.match(bloco, /if \(_wakeLock \|\| _wakeLockPedido\) return;/);
});

// ── Comportamento real do bloco (solo, sala parada, retorno) ────────────────
function montarWakeLock(pedidos) {
  const ouvintesDoc = {};
  const ouvintesWin = {};
  const timers = [];
  const intervalos = [];
  const video = {
    paused: true, loop: false, muted: false, style: {}, attrs: {},
    setAttribute(nome, valor) { this.attrs[nome] = valor; },
    play() { this.paused = false; return Promise.resolve(); },
    pause() { this.paused = true; },
  };
  const contexto = {
    console,
    navigator: { wakeLock: { request: () => pedidos.shift()() } },
    document: {
      visibilityState: 'visible',
      documentElement: { dataset: {} },
      body: { appendChild() {} },
      createElement: () => video,
      addEventListener: (nome, fn) => { (ouvintesDoc[nome] = ouvintesDoc[nome] || []).push(fn); },
    },
    window: { addEventListener: (nome, fn) => { (ouvintesWin[nome] = ouvintesWin[nome] || []).push(fn); } },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    setInterval: (fn, ms) => { intervalos.push({ fn, ms }); return intervalos.length; },
  };
  vm.createContext(contexto);
  vm.runInContext(bloco, contexto);
  const disparar = (mapa, nome) => (mapa[nome] || []).forEach((fn) => fn());
  return { contexto, video, timers, intervalos, dispararDoc: (n) => disparar(ouvintesDoc, n), dispararWin: (n) => disparar(ouvintesWin, n) };
}
const tick = () => new Promise((r) => setImmediate(r));
function novoLock() {
  const lock = { released: false, ouvintes: {},
    addEventListener(nome, fn) { this.ouvintes[nome] = fn; },
    release() { this.released = true; return Promise.resolve(); } };
  return lock;
}

test('pedido recusado na abertura renova no gesto e na vigia (sala parada)', async () => {
  const lock = novoLock();
  const { contexto, video, intervalos, dispararDoc } = montarWakeLock([
    () => Promise.reject(new Error('sem gesto')),
    () => Promise.resolve(lock),
  ]);
  contexto.ativarWakeLock();
  await tick(); await tick();
  // recusado: caiu no vídeo de reserva
  assert.equal(video.paused, false);
  // sistema pausou o vídeo com a sala parada: vigia de 15s retoma
  video.paused = true;
  assert.equal(intervalos.length, 1);
  assert.equal(intervalos[0].ms, 15000);
  intervalos[0].fn();
  assert.equal(video.paused, false);
  // gesto também renova (entrar na sala, tocar em Editar etc.)
  video.paused = true;
  dispararDoc('pointerdown');
  assert.equal(video.paused, false);
});

test('revogação do sistema e lock released readquirem sozinhos', async () => {
  const lock1 = novoLock();
  const lock2 = novoLock();
  const lock3 = novoLock();
  const { contexto, timers, intervalos } = montarWakeLock([
    () => Promise.resolve(lock1),
    () => Promise.resolve(lock2),
    () => Promise.resolve(lock3),
  ]);
  contexto.ativarWakeLock();
  await tick(); await tick();
  // sistema revogou: evento release agenda reativação
  lock1.released = true;
  lock1.ouvintes.release();
  assert.equal(timers.length, 1);
  timers[0].fn();
  await tick(); await tick();
  // lock2 ativo: vigia não pede de novo
  intervalos[0].fn();
  await tick();
  // soltou sem avisar: released é detectado e pede outra vez
  lock2.released = true;
  intervalos[0].fn();
  await tick(); await tick();
});

test('ocultar solta, voltar/foco/pageshow readquirem', async () => {
  const lock1 = novoLock();
  const lock2 = novoLock();
  const lock3 = novoLock();
  const montado = montarWakeLock([
    () => Promise.resolve(lock1),
    () => Promise.resolve(lock2),
    () => Promise.resolve(lock3),
  ]);
  const { contexto, dispararDoc, dispararWin } = montado;
  contexto.ativarWakeLock();
  await tick(); await tick();
  contexto.document.visibilityState = 'hidden';
  dispararDoc('visibilitychange');
  assert.equal(lock1.released, true);
  contexto.document.visibilityState = 'visible';
  dispararWin('pageshow');
  await tick(); await tick();
  contexto.document.visibilityState = 'hidden';
  dispararWin('pagehide');
  assert.equal(lock2.released, true);
  contexto.document.visibilityState = 'visible';
  dispararWin('focus');
  await tick(); await tick();
});

test('vídeo de reserva é MP4 válido e toca junto do lock nativo', async () => {
  const m = bloco.match(/data:video\/mp4;base64,([A-Za-z0-9+/=]+)/);
  assert.ok(m, 'base64 do vídeo presente');
  assert.equal(m[1].length % 4, 0, 'base64 íntegro, sem truncar');
  const bytes = Buffer.from(m[1], 'base64');
  assert.match(bytes.subarray(4, 8).toString(), /ftyp/);
  assert.ok(bytes.includes(Buffer.from('moov')), 'MP4 com moov, reproduzível');
  const lock = novoLock();
  const { contexto, video } = montarWakeLock([() => Promise.resolve(lock)]);
  contexto.ativarWakeLock();
  await tick(); await tick();
  // mesmo com o nativo aceito, o vídeo também está tocando (segunda trava)
  assert.equal(video.paused, false);
  assert.equal(video.attrs.muted, '');
  assert.equal(video.attrs.playsinline, '');
  assert.equal(contexto.document.documentElement.dataset.telaLigada, 'nativo+video');
});
