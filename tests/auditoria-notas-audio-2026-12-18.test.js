// Auditoria das notas do áudio — 2026-12-18: pad fixo/sintetizado
// (não o local) sai na nota escolhida (Dó=Dó, Mi=Mi, Dó#=Dó#) em
// todos os timbres/oitavas, e o afinador lê a nota tocada sem cair
// para sub-harmônico em sinal sustentado (defeito da autocorrelação
// antiga, corrigido com YIN). Frequências A440/temperamento igual.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const a = html.indexOf(inicio);
  assert.ok(a >= 0, 'trecho encontrado: ' + inicio);
  const b = html.indexOf(fim, a);
  assert.ok(b > a, 'fim do trecho: ' + fim);
  return html.slice(a, b);
}
const codigo = [
  trecho('function midiToFreq', '\n'),
  trecho('var _TUNER_STRINGS = {', '\n};') + '\n};',
  trecho('// Auditoria 2026-12-18: a frequência alvo', 'var _TUNER_TUNING_LABELS'),
  trecho('function _tunerACF', '\nfunction _tunerUpdateDisplay'),
  trecho('function iniciarPad(el) {', '\n// ── Biblioteca de pads locais'),
].join('\n');

const NOTAS = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const freqExata = midi => 440 * Math.pow(2, (midi - 69) / 12);
const cents = (f, ref) => 1200 * Math.log2(f / ref);

let seq = 0;
function param() {
  return { value: 0, setValueAtTime(v) { this.value = v; },
    linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
    cancelScheduledValues() {}, setTargetAtTime(v) { this.value = v; } };
}
function montarCtx() {
  const oscs = [], arestas = new Map();
  function no(tipo) {
    const n = { _id: ++seq, _tipo: tipo, type: '', frequency: param(),
      detune: param(), gain: param(), pan: param(), Q: param(),
      connect(dest) {
        if (dest && dest._id) {
          if (!arestas.has(n._id)) arestas.set(n._id, []);
          arestas.get(n._id).push(dest);
        }
      },
      start() {}, stop() {} };
    return n;
  }
  const ctx = { currentTime: 0, sampleRate: 44100, state: 'running', resume() {},
    createOscillator() { const o = no('osc'); oscs.push(o); return o; },
    createGain() { return no('gain'); },
    createBiquadFilter() { return no('filter'); },
    createStereoPanner() { return no('pan'); },
    destination: no('dest') };
  return { ctx, oscs, arestas };
}
function ganhoDoOsc(osc, arestas) {
  const fila = [...(arestas.get(osc._id) || [])], vistos = new Set();
  while (fila.length) {
    const n = fila.shift();
    if (vistos.has(n._id)) continue;
    vistos.add(n._id);
    if (n._tipo === 'gain') return n.gain.value;
    fila.push(...(arestas.get(n._id) || []));
  }
  return 0;
}

test('pads sintetizados: fundamental na nota escolhida, 5 timbres x 12 notas x oitavas', () => {
  for (const tipo of ['worship','shimmer','vocalair','analogwarm','cinematic']) {
    for (const oitava of [2, 3, 4, 5]) {
      for (let idx = 0; idx < 12; idx++) {
        const { ctx, oscs, arestas } = montarCtx();
        const sandbox = { console, Math, padNodes: {}, padTipoAtual: tipo,
          _getAudioCtx: () => ctx, _getPadsAudioBus: () => ctx.destination,
          _getPadsSpaceBus: () => ctx.destination, showToast() {},
          document: { getElementById: () => ({ value: '70' }) },
          atualizarBtnPad() {}, padsLocalTocar() {} };
        vm.createContext(sandbox);
        vm.runInContext(codigo, sandbox);
        const midi = (oitava + 1) * 12 + idx;
        sandbox.iniciarPad({ dataset: { idx: String(idx), midi: String(midi) },
          classList: { add() {} }, setAttribute() {} });
        const alvo = freqExata(midi);
        const musicais = oscs.filter(o => o.frequency.value >= 20);
        assert.ok(musicais.length >= 3, tipo + ' tem osciladores musicais');
        let somaG = 0, somaC = 0;
        for (const o of musicais) {
          const razao = o.frequency.value / alvo;
          // Toda camada é harmônico da nota (sub/fundamental/oitavas),
          // nunca outra nota da escala.
          const harmonicos = [0.5, 1, 1.5, 2, 3, 4, 5, 7];
          assert.ok(harmonicos.some(h => Math.abs(razao - h) < 0.01),
            tipo + ' ' + NOTAS[idx] + oitava + ': razão ' + razao.toFixed(3) + ' é harmônico');
          assert.ok(Math.abs(o.detune.value) <= 13,
            tipo + ': detune de chorus contido (' + o.detune.value + ' cents)');
          if (Math.abs(razao - 1) < 0.01) {
            const g = ganhoDoOsc(o, arestas);
            somaG += g; somaC += g * o.detune.value;
          }
        }
        assert.ok(somaG > 0, tipo + ' ' + NOTAS[idx] + ' tem fundamental');
        // Centro da fundamental (detunes simétricos) = nota exata.
        assert.ok(Math.abs(somaC / somaG) < 0.6,
          tipo + ' ' + NOTAS[idx] + oitava + ' centro ' + (somaC / somaG).toFixed(2) + ' cents');
      }
    }
  }
});

function sintetizar(freq, sampleRate, harmonicos, opcoes) {
  const o = opcoes || {};
  const buf = new Float32Array(8192);
  let seed = 42;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
  for (let i = 0; i < buf.length; i++) {
    let v = 0;
    harmonicos.forEach((amp, h) => {
      v += amp * Math.sin(2 * Math.PI * freq * (h + 1) * i / sampleRate + h * 0.7);
    });
    if (o.decaindo) v *= Math.exp(-(i / sampleRate) * 6);
    buf[i] = (o.amplitude || 0.45) * v + (o.ruido || 0) * rnd();
  }
  return buf;
}
const PERFIS = {
  'seno puro': [1],
  'violão típico': [1, 0.55, 0.35, 0.22, 0.13, 0.08],
  '2º harmônico forte': [0.55, 1, 0.3, 0.45, 0.12, 0.25],
  'fundamental fraca': [0.3, 0.9, 0.6, 0.4, 0.3, 0.2],
};
function sandboxAfinador() {
  const sandbox = { console, Math };
  vm.createContext(sandbox);
  vm.runInContext(codigo, sandbox);
  return sandbox;
}

test('afinador: cordas de todos os instrumentos leem a nota certa (sustentado, 44.1/48k)', () => {
  const sandbox = sandboxAfinador();
  const vistos = new Set();
  for (const afins of Object.values(sandbox._TUNER_STRINGS)) {
    for (const cordas of Object.values(afins)) {
      for (const corda of cordas) {
        // Alvo exato A440 derivado do nome, sem arredondamento.
        const m = corda.n.match(/^([A-G]#?)(\d)$/);
        const exata = freqExata((parseInt(m[2], 10) + 1) * 12 + NOTAS.indexOf(m[1]));
        assert.ok(Math.abs(cents(corda.f, exata)) < 0.01,
          corda.n + ' alvo exato (' + corda.f.toFixed(3) + ' Hz)');
        if (vistos.has(corda.n)) continue;
        vistos.add(corda.n);
        for (const sr of [44100, 48000]) {
          for (const [perfil, harm] of Object.entries(PERFIS)) {
            const det = sandbox._tunerACF(sintetizar(exata, sr, harm), sr);
            assert.ok(det > 0, corda.n + ' ' + perfil + ' ' + sr + ' tem leitura');
            assert.ok(Math.abs(cents(det, exata)) < 10,
              corda.n + ' ' + perfil + ' ' + sr + ': lido ' + det.toFixed(2) +
              ' Hz (' + cents(det, exata).toFixed(1) + ' cents)');
          }
        }
      }
    }
  }
});

test('afinador: 12 notas com desvio, decaimento, ruído e silêncio', () => {
  const sandbox = sandboxAfinador();
  for (let oitava = 1; oitava <= 5; oitava++) {
    for (let idx = 0; idx < 12; idx++) {
      const f = freqExata((oitava + 1) * 12 + idx);
      if (f < 25 || f > 1100) continue;
      for (const desvio of [-40, 0, 40]) {
        const alvo = f * Math.pow(2, desvio / 1200);
        const det = sandbox._tunerACF(
          sintetizar(alvo, 44100, PERFIS['violão típico']), 44100);
        assert.ok(det > 0 && Math.abs(cents(det, alvo)) < 10,
          NOTAS[idx] + oitava + ' desvio ' + desvio + ': ' +
          (det > 0 ? cents(det, alvo).toFixed(1) + ' cents' : 'sem leitura'));
      }
      const decaindo = sandbox._tunerACF(
        sintetizar(f, 48000, PERFIS['violão típico'], { decaindo: true, ruido: 0.05 }), 48000);
      assert.ok(decaindo > 0 && Math.abs(cents(decaindo, f)) < 15,
        NOTAS[idx] + oitava + ' decaindo+ruído lê a nota');
    }
  }
  // Silêncio/ruído puro não inventa nota.
  assert.strictEqual(sandbox._tunerACF(new Float32Array(8192), 44100), -1);
  const ruido = sintetizar(0, 44100, [0], { ruido: 0.2 });
  assert.strictEqual(sandbox._tunerACF(ruido, 44100), -1);
});
