// Varredura do metrônomo + novo afinador — 2026-12-16.
// Autorização do Neto: só metrônomo e afinador, celular/tablet/PC.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const i = html.indexOf(inicio);
  assert.ok(i > 0, 'não achei ' + inicio);
  const j = html.indexOf(fim, i);
  assert.ok(j > i, 'não achei fim de ' + inicio);
  return html.slice(i, j);
}
function elemento() {
  const classes = new Set();
  return {
    style: { setProperty() {} }, textContent: '', innerText: '', innerHTML: '',
    disabled: false, dataset: {}, children: [],
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle(c, v) { v ? classes.add(c) : classes.delete(c); return !!v; }
    },
    setAttribute() {}, getBoundingClientRect: () => ({ left: 10, top: 10, bottom: 54, width: 220 }),
    contains: () => false, focus() {}, addEventListener() {}, appendChild() {}, hidden: false
  };
}

test('metrônomo: BPM seguro 40–300, 6/8 usa colcheia, parar cancela agendados', async () => {
  const els = {};
  const ctx = {
    console, setTimeout, clearTimeout,
    document: {
      hidden: false,
      getElementById: id => els[id] || (els[id] = elemento()),
      querySelectorAll: () => [], addEventListener() {}
    },
    window: { addEventListener() {} },
    bpm: 0, isPlaying: false, isViewer: false, _bpmRascunho: null,
    metroBeatsPerBar: 6, metroBeatUnit: 8, metroSubdivision: 1,
    metroFlashActive: false, metroSoundPreset: 'sine',
    metroAccelActive: false, metroAccelTarget: 160, metroAccelStep: 5,
    nextNoteTime: 0, metroBeatIndex: 0, metroSubIndex: 0, timerID: null,
    metroFlashTimer: null, tapTimes: [],
    _markDirty() {}, atualizarIndicador() {}, broadcastEstado() {},
    showToast() {},
    _metroSounds: { sine: { play() {} } },
    _metroSoundIcons: {}, _metroSoundLabels: {},
    _getAudioCtx: () => ctx._actx,
    _getAudioChain: () => ({})
  };
  ctx._actx = {
    currentTime: 10, state: 'suspended',
    resume: async () => { ctx._actx.state = 'running'; },
    createGain: () => ({
      gain: { value: 1, cancelScheduledValues() { this.cancelado = true; } },
      connect() {}, disconnect() { this.desconectado = true; }
    })
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function _metroBpmSeguro(valor)', '// ─── METRÔNOMO'), ctx);
  vm.runInContext(trecho('var _metroCliquesAgendados', '// ---- Metro controls ----'), ctx);
  vm.runInContext(trecho('var _metroFabOpen', '// ─── CAMPO HARMONICO'), ctx);

  assert.equal(vm.runInContext('_metroBpmSeguro(0)', ctx), 120);
  assert.equal(vm.runInContext('_metroBpmSeguro(999)', ctx), 300);
  assert.equal(vm.runInContext('_metroBpmSeguro(20)', ctx), 40);
  vm.runInContext('bpm = 120;', ctx);
  assert.equal(vm.runInContext('_metroSegundosPorTempo()', ctx), 0.25); // 6/8: colcheia
  vm.runInContext('metroBeatUnit = 4;', ctx);
  assert.equal(vm.runInContext('_metroSegundosPorTempo()', ctx), 0.5);

  await vm.runInContext('togglePlay()', ctx);
  assert.equal(ctx.isPlaying, true);
  assert.ok(vm.runInContext('_metroCliquesAgendados.length', ctx) > 0);
  const ganhos = vm.runInContext('_metroCliquesAgendados.map(i => i.gain)', ctx);
  await vm.runInContext('togglePlay()', ctx);
  assert.equal(ctx.isPlaying, false);
  assert.equal(vm.runInContext('_metroCliquesAgendados.length', ctx), 0);
  assert.ok(ganhos.every(g => g.desconectado), 'cliques agendados cancelados ao parar');

  // Flash é agendado para o instante do clique, não na hora de agendar.
  assert.match(html, /var atraso = Math\.max\(0, \(time - ctx\.currentTime\) \* 1000\)/);
  // Segundo plano agenda mais à frente em vez de parar de agendar.
  assert.match(html, /var horizonte = document\.hidden \? 1\.2 : 0\.12/);
  assert.doesNotMatch(html, /if \(document\.hidden\) \{ timerID = setTimeout\(scheduler/);
  // Sem código morto do badge/contadores.
  assert.doesNotMatch(html, /metro-fab-bpm-badge|metroAccelBarCount|metroAccelInterval|metro-toggler-chevron/);
  // Tema claro e alvos maiores.
  assert.match(html, /body\.theme-light #metro-sound-menu/);
  assert.match(html, /\.metro-adj-btn\{min-height:48px/);
  assert.match(html, /id="play-btn"[^>]*min-height:56px/);
});

test('afinador: visual do app, botões grandes, painel rolável e fechável', () => {
  assert.doesNotMatch(html, /AFINADOR RACK|Chromatic Tuner|tunerShock|Courier|#00ff64/);
  assert.match(html, /#tuner-panel \{[^}]*background: var\(--bg-secondary\)/s);
  assert.match(html, /#tuner-panel \{[^}]*max-height: calc\(100dvh/s);
  assert.match(html, /#tuner-panel \{[^}]*overflow-y: auto/s);
  assert.match(html, /\.tuner-chip \{[^}]*min-height: 48px/s);
  assert.match(html, /\.tuner-string \{[^}]*min-height:64px/s);
  assert.doesNotMatch(html, /tuner-start-btn|Iniciar afinação|toggleTunerMic/);
  assert.match(html, /class="tuner-close" onclick="toggleTuner\(false\)"/);
  assert.match(html, /class="tuner-btn-label">Afinar</);
  // Toque fora fecha sem vazar para a cifra.
  assert.match(html, /classe\('tuner-panel', 'open'\)/);
});

test('afinador: fechar durante a permissão não liga o microfone depois', async () => {
  const els = {};
  let resolverPermissao;
  let tracksParadas = 0;
  const stream = { getTracks: () => [{ stop() { tracksParadas++; } }],
    getAudioTracks: () => [] };
  const ctx = {
    console, setTimeout, clearTimeout, performance,
    document: {
      getElementById: id => els[id] || (els[id] = elemento()),
      activeElement: null
    },
    window: { isSecureContext: true },
    navigator: { mediaDevices: { getUserMedia: () =>
      new Promise(r => { resolverPermissao = () => r(stream); }) } },
    showToast() {},
    _tunerAberto: true, _tunerAtivo: false, _tunerStream: null,
    _tunerCtx: null, _tunerAnalyser: null, _tunerRaf: null,
    _tunerFreqBuf: [], _tunerLastNote: '', _tunerLastCents: null,
    _tunerInst: 'guitar', _tunerTuning: 'standard', _tunerStringIdx: 0,
    _tunerMicGen: 0, _tunerCordasAfinadas: {}, _tunerUltimoSinal: 0, _tunerAutoNextCorda: null,
    _tunerFonteEscolha: null, _tunerFonteAtiva: null, _tunerFontesExternas: [],
    _tunerFonteRecusadaId: null, _tunerFonteQuerIniciar: false,
    _tunerDeviceChangeInstalado: false, _tunerFonteVerificacao: 0,
    _fecharOutrosPaineis() {},
    _TUNER_INSTS: { guitar: { label: 'Guitarra', tunings: ['standard'] } },
    _TUNER_TUNING_LABELS: { standard: 'Padrão' },
    _TUNER_STRINGS: { guitar: { standard: [{ n: 'E2', f: 82.41 }] } }
  };
  ctx.window.AudioContext = function() { throw new Error('não deve criar contexto'); };
  vm.createContext(ctx);
  vm.runInContext(trecho('function toggleTuner(forceState)', '// ── Fim Afinador'), ctx);
  vm.runInContext('toggleTuner(true)', ctx); // abrir já inicia, sem botão Iniciar
  await Promise.resolve(); await Promise.resolve(); // verificação de fontes, depois permissão
  vm.runInContext('toggleTuner(false)', ctx); // fecha com o prompt aberto
  resolverPermissao();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(ctx._tunerAtivo, false);
  assert.ok(tracksParadas > 0, 'stream tardio foi encerrado');
  // Sem processamento que distorce o pitch.
  assert.match(html, /echoCancellation: false, noiseSuppression: false, autoGainControl: false/);
  assert.match(html, /fftSize = 8192/);
});

test('afinador: cents são da corda-alvo e auto-avanço agenda uma vez', async () => {
  const els = {};
  const ctx = {
    console, setTimeout, clearTimeout,
    document: { getElementById: id => els[id] || (els[id] = elemento()) },
    navigator: {},
    _tunerAberto: true, _tunerAtivo: true, _tunerStream: null,
    _tunerCtx: null, _tunerAnalyser: null, _tunerRaf: null,
    _tunerFreqBuf: [], _tunerLastNote: '', _tunerLastCents: null,
    _tunerInst: 'guitar', _tunerTuning: 'standard', _tunerStringIdx: 0,
    _tunerMicGen: 0, _tunerCordasAfinadas: {}, _tunerUltimoSinal: 0, _tunerAutoNextCorda: null,
    _tunerFonteEscolha: null, _tunerFonteAtiva: null, _tunerFontesExternas: [],
    _tunerFonteRecusadaId: null, _tunerFonteQuerIniciar: false,
    _tunerDeviceChangeInstalado: false, _tunerFonteVerificacao: 0,
    _TUNER_INSTS: { guitar: { label: 'Guitarra', tunings: ['standard'] } },
    _TUNER_TUNING_LABELS: { standard: 'Padrão' },
    _TUNER_STRINGS: { guitar: { standard: [
      { n: 'E2', f: 82.41 }, { n: 'A2', f: 110.00 }
    ] } }
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function toggleTuner(forceState)', '// ── Fim Afinador'), ctx);
  // A2 exato com alvo E2: cents grandes em relação ao alvo (não "+0").
  vm.runInContext('_tunerUpdateDisplay(110)', ctx);
  assert.equal(els['tuner-note'].textContent, 'A2');
  assert.ok(Number(els['tuner-cents'].textContent) > 400);
  // Sustentando E2 afinado, avança uma vez (não empurra o prazo).
  for (let i = 0; i < 5; i++) vm.runInContext('_tunerUpdateDisplay(82.41)', ctx);
  await new Promise(r => setTimeout(r, 1000));
  assert.equal(ctx._tunerStringIdx, 1);
});

test('afinador: detecção reconhece graves e agudos sem oitava errada', () => {
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(trecho('function _tunerACF(buf, sampleRate)', 'function _tunerUpdateDisplay'), ctx);
  for (const freq of [30.87, 41.20, 82.41, 110, 440]) {
    const buf = new Float32Array(8192);
    for (let i = 0; i < buf.length; i++)
      buf[i] = 0.5 * Math.sin(2 * Math.PI * freq * i / 48000) +
               0.2 * Math.sin(4 * Math.PI * freq * i / 48000);
    ctx._buf = buf;
    const detectada = vm.runInContext('_tunerACF(_buf, 48000)', ctx);
    const cents = Math.abs(1200 * Math.log2(detectada / freq));
    assert.ok(cents < 25, freq + ' Hz detectada como ' + detectada);
  }
  const silencio = new Float32Array(8192);
  ctx._buf = silencio;
  assert.equal(vm.runInContext('_tunerACF(_buf, 48000)', ctx), -1);
});

test('metrônomo: show fecha painel, sem rajada atrasada, PARAR vermelho no claro', () => {
  assert.match(html, /function _fecharPaineisShow\(exceto\) \{[\s\S]{0,400}?toggleMetroFab\(false\)/);
  assert.match(html, /while \(nextNoteTime < actx\.currentTime - 0\.08/);
  assert.match(html, /body\.theme-light #play-btn\[aria-pressed="true"\] \{\s+background: #d95f57 !important;/);
  assert.match(html, /isFinite\(window\._metroVol\)/);
});
