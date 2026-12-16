// Pontinho entre notas + placa de áudio no afinador — 2026-12-16.
// Autorização do Neto: só estes dois, celular/tablet/PC.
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

test('pontinho: espaço depois do acorde vira separador discreto', () => {
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(trecho('function ehAcorde(tk)', 'function escapeHtml('), ctx);
  vm.runInContext(trecho('function _cifraTokenEhAcorde(token)', '// ─── TRANSPOSIÇÃO'), ctx);
  const f = (v) => vm.runInContext('_cifraComPontinhos(' + JSON.stringify(v) + ')', ctx);

  assert.equal(f('C '), 'C · ');
  assert.equal(f('C G Am F'), 'C · G · Am · F');
  assert.equal(f('C · G · Am · F'), 'C · G · Am · F', 'idempotente');
  assert.equal(f('C  G\nAm   F'), 'C · G\nAm · F', 'quebras preservadas');
  assert.equal(f('C/E F#m7(11)/C# Bb'), 'C/E · F#m7(11)/C# · Bb', 'inversões/extensões');
  assert.equal(f('(C G) | Am F |'), '(C · G) | Am · F |');
  assert.equal(f('Intro C G repetir'), 'Intro C · G repetir', 'palavra comum sem pontinho');
  assert.equal(f('C-G Am-F'), 'C-G Am-F', 'hífen existente não é refeito');
  assert.equal(f(''), '');
});

test('pontinho: cursor acompanha e apagar remove o separador inteiro', () => {
  const ctx = { console, onChordInput() {} };
  vm.createContext(ctx);
  vm.runInContext(trecho('function ehAcorde(tk)', 'function escapeHtml('), ctx);
  vm.runInContext(trecho('function _cifraTokenEhAcorde(token)', '// ─── TRANSPOSIÇÃO'), ctx);
  const ta = {
    value: 'C G', selectionStart: 2, selectionEnd: 2,
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  };
  ctx._ta = ta;
  vm.runInContext('_cifraAplicarPontinhos(_ta)', ctx);
  assert.equal(ta.value, 'C · G');
  assert.equal(ta.selectionStart, 4, 'cursor depois do pontinho, antes do G');

  ta.value = 'C · '; ta.selectionStart = ta.selectionEnd = 4;
  let preveniu = false;
  ctx._ev = { inputType: 'deleteContentBackward', preventDefault() { preveniu = true; } };
  vm.runInContext('_cifraAntesInput(_ev, _ta)', ctx);
  assert.equal(preveniu, true);
  assert.equal(ta.value, 'C', 'no fim apaga espaço+pontinho de uma vez');

  ta.value = 'C · G'; ta.selectionStart = ta.selectionEnd = 4;
  vm.runInContext('_cifraAntesInput(_ev, _ta)', ctx);
  assert.equal(ta.value, 'C G', 'entre acordes volta a espaço, sem colar notas');
  assert.equal(ta.selectionStart, 2);

  // Parser/campo harmônico continuam enxergando só os acordes.
  assert.match(html, /placeholder="C · G · Am · F"/);
  assert.match(html, /onbeforeinput="_cifraAntesInput\(event,this\)"/);
  assert.match(html, /_esc\(_cifraComPontinhos\(content\)\)/);
});

function elemento() {
  const classes = new Set();
  const el = {
    style: { setProperty() {} }, textContent: '', innerText: '', innerHTML: '',
    disabled: false, dataset: {}, children: [], hidden: false, _ouvintes: {},
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle(c, v) { v ? classes.add(c) : classes.delete(c); return !!v; }
    },
    setAttribute(k, v) { el[k] = v; },
    getBoundingClientRect: () => ({ left: 10, top: 10, bottom: 54, width: 220 }),
    contains: () => false, focus() {},
    appendChild(filho) { el.children.push(filho); return filho; },
    addEventListener(tipo, fn) { (el._ouvintes[tipo] = el._ouvintes[tipo] || []).push(fn); },
    clicar() { (el._ouvintes.click || []).forEach(fn => fn()); }
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return el._html || ''; },
    set(v) { el._html = v; if (!v) el.children = []; }
  });
  return el;
}

test('afinador: identifica Matribox, pergunta e só abre a fonte escolhida', async () => {
  const els = {};
  let dispositivos = [
    { kind: 'audioinput', deviceId: 'mic-interno', label: 'Microfone do tablet' },
    { kind: 'audioinput', deviceId: 'matribox-1', label: 'Matribox II Pro USB Audio' }
  ];
  const pedidos = [];
  let ouvinteDeviceChange = null;
  let tracksParadas = 0;
  function streamPara(constraints) {
    const id = constraints.audio.deviceId && constraints.audio.deviceId.exact;
    const track = {
      label: id === 'matribox-1' ? 'Matribox II Pro USB Audio' : 'Microfone do tablet',
      getSettings: () => ({ deviceId: id || 'mic-interno' }),
      stop() { tracksParadas++; }
    };
    return { getTracks: () => [track], getAudioTracks: () => [track], _track: track };
  }
  const ctx = {
    console, setTimeout, clearTimeout, performance,
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    document: {
      getElementById: id => els[id] || (els[id] = elemento()),
      createElement: () => elemento(),
      activeElement: null
    },
    window: { isSecureContext: true },
    navigator: { mediaDevices: {
      enumerateDevices: async () => dispositivos,
      addEventListener: (tipo, fn) => { if (tipo === 'devicechange') ouvinteDeviceChange = fn; },
      getUserMedia: async (constraints) => { pedidos.push(constraints); return streamPara(constraints); }
    } },
    showToast() {},
    _tunerAberto: false, _tunerAtivo: false, _tunerStream: null,
    _tunerCtx: null, _tunerAnalyser: null, _tunerRaf: null,
    _tunerFreqBuf: [], _tunerLastNote: '', _tunerLastCents: null,
    _tunerInst: 'guitar', _tunerTuning: 'standard', _tunerStringIdx: 0,
    _tunerMicGen: 0, _tunerCordasAfinadas: {}, _tunerUltimoSinal: 0, _tunerAutoNextCorda: null,
    _tunerFonteEscolha: null, _tunerFonteAtiva: null, _tunerFontesExternas: [],
    _tunerFonteRecusadaId: null, _tunerFonteQuerIniciar: false,
    _tunerDeviceChangeInstalado: false, _tunerFonteVerificacao: 0,
    _TUNER_INSTS: { guitar: { label: 'Guitarra', tunings: ['standard'] } },
    _TUNER_TUNING_LABELS: { standard: 'Padrão' },
    _TUNER_STRINGS: { guitar: { standard: [{ n: 'E2', f: 82.41 }] } },
    _fecharOutrosPaineis() {}
  };
  ctx.window.AudioContext = function() {
    return {
      state: 'running', sampleRate: 48000,
      resume: async () => {}, close: async () => {},
      createAnalyser: () => ({ fftSize: 0, getFloatTimeDomainData() {} }),
      createMediaStreamSource: () => ({ connect() {} })
    };
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function toggleTuner(forceState)', '// ── Fim Afinador'), ctx);

  vm.runInContext('toggleTuner(true)', ctx);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(pedidos.length, 0, 'abrir o painel não liga microfone escondido');
  assert.ok(ouvinteDeviceChange, 'devicechange instalado');
  let botoes = els['tuner-fonte-acoes'].children;
  assert.deepEqual(botoes.map(b => b.textContent),
    ['Usar Matribox II Pro USB Audio', 'Usar microfone do aparelho']);
  assert.match(els['tuner-fonte-ajuda'].textContent, /Placa de áudio identificada/);

  // Iniciar sem escolher: pergunta de novo, sem abrir fonte nenhuma.
  await vm.runInContext('toggleTunerMic()', ctx);
  assert.equal(pedidos.length, 0);
  assert.equal(ctx._tunerFonteQuerIniciar, true);

  botoes = els['tuner-fonte-acoes'].children;
  botoes[0].clicar(); // Usar Matribox
  await new Promise(r => setTimeout(r, 0));
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].audio.deviceId.exact, 'matribox-1');
  assert.equal(ctx._tunerAtivo, true);
  assert.equal(ctx._tunerFonteAtiva.label, 'Matribox II Pro USB Audio');
  assert.match(els['tuner-fonte-atual'].textContent, /Ouvindo: Matribox/);

  // Desconectou a placa: para, avisa e não cai escondido para o microfone.
  dispositivos = [dispositivos[0]];
  const track = ctx._tunerStream._track;
  track.onended();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(ctx._tunerAtivo, false);
  assert.equal(ctx._tunerFonteEscolha, null);
  assert.match(els['tuner-status'].textContent, /Placa de áudio desconectada/);
  assert.ok(tracksParadas > 0, 'fonte liberada');

  // Escolher o microfone do aparelho abre sem deviceId forçado.
  vm.runInContext("tunerEscolherFonte('aparelho')", ctx);
  await vm.runInContext('toggleTunerMic()', ctx);
  assert.equal(pedidos.length, 2);
  assert.equal(pedidos[1].audio.deviceId, undefined);
  assert.equal(ctx._tunerFonteAtiva.label, 'Microfone do tablet');

  vm.runInContext('toggleTuner(false)', ctx);
  assert.equal(ctx._tunerAtivo, false);
  assert.equal(ctx._tunerFonteAtiva, null, 'fechar libera a fonte');

  assert.match(html, /id="tuner-fonte"/);
  assert.match(html, /\.tuner-fonte-btn \{[^}]*min-height:52px/s);
  assert.match(html, /enumerateDevices/);
  assert.match(html, /addEventListener\('devicechange'/);
});
