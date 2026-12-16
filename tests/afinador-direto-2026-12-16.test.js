// Afinador direto ao abrir — 2026-12-16. Autorização do Neto: só o afinador.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function elemento() {
  const classes = new Set();
  const el = {
    style: {}, textContent: '', children: [], hidden: false,
    classList: { add: c => classes.add(c), remove: c => classes.delete(c),
      contains: c => classes.has(c), toggle(c, v) { v ? classes.add(c) : classes.delete(c); } },
    setAttribute() {}, contains: () => false, focus() {},
    appendChild(f) { el.children.push(f); return f; },
    addEventListener() {}
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return el._html || ''; }, set(v) { el._html = v; if (!v) el.children = []; }
  });
  return el;
}

test('afinador: abrir já afina, sem botão Iniciar; fechar libera', async () => {
  assert.doesNotMatch(html, /tuner-start-btn|Iniciar afinação|toggleTunerMic|Escolha a corda e inicie/);
  assert.match(html, /class="tuner-close" onclick="toggleTuner\(false\)" aria-label="Fechar afinador"/);

  const els = {}; const pedidos = []; let paradas = 0;
  const track = { label: 'Microfone do aparelho', stop() { paradas++; },
    getSettings: () => ({ deviceId: 'mic-1' }) };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const ctx = {
    console, setTimeout, clearTimeout, performance, requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    document: { getElementById: id => els[id] || (els[id] = elemento()), activeElement: null },
    window: { isSecureContext: true },
    navigator: { mediaDevices: {
      enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'mic-1', label: 'Microfone do tablet' }],
      addEventListener() {},
      getUserMedia: async c => { pedidos.push(c); return stream; }
    } },
    showToast() {},
    _tunerAberto: false, _tunerAtivo: false, _tunerStream: null, _tunerCtx: null,
    _tunerAnalyser: null, _tunerRaf: null, _tunerFreqBuf: [], _tunerLastNote: '',
    _tunerLastCents: null, _tunerInst: 'guitar', _tunerTuning: 'standard',
    _tunerStringIdx: 0, _tunerMicGen: 0, _tunerCordasAfinadas: {},
    _tunerUltimoSinal: 0, _tunerAutoNextCorda: null, _tunerFonteEscolha: null,
    _tunerFonteAtiva: null, _tunerFontesExternas: [], _tunerFonteRecusadaId: null,
    _tunerFonteQuerIniciar: false, _tunerDeviceChangeInstalado: false,
    _tunerFonteVerificacao: 0, _fecharOutrosPaineis() {},
    _TUNER_INSTS: { guitar: { label: 'Guitarra', tunings: ['standard'] } },
    _TUNER_TUNING_LABELS: { standard: 'Padrão' },
    _TUNER_STRINGS: { guitar: { standard: [{ n: 'E2', f: 82.41 }] } }
  };
  ctx.window.AudioContext = function() {
    return { state: 'running', sampleRate: 48000, resume: async () => {},
      close: async () => {}, createAnalyser: () => ({ fftSize: 0, getFloatTimeDomainData() {} }),
      createMediaStreamSource: () => ({ connect() {} }) };
  };
  vm.createContext(ctx);
  const i = html.indexOf('function toggleTuner(forceState)');
  vm.runInContext(html.slice(i, html.indexOf('// ── Fim Afinador', i)), ctx);

  vm.runInContext('toggleTuner(true)', ctx); // um toque no lateral
  await new Promise(r => setTimeout(r, 0));
  assert.equal(pedidos.length, 1, 'abrir já pede a fonte e começa a afinar');
  assert.equal(ctx._tunerAtivo, true);
  assert.match(els['tuner-status'].textContent, /Ouvindo/);
  assert.match(els['tuner-fonte-atual'].textContent, /Ouvindo:/);

  vm.runInContext('toggleTuner(false)', ctx);
  assert.equal(ctx._tunerAtivo, false);
  assert.equal(ctx._tunerFonteAtiva, null);
  assert.ok(paradas > 0, 'fechar libera a fonte');
});
