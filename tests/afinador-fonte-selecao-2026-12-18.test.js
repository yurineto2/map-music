// Micro ajuste — 2026-12-18: fonte do afinador.
// Celular: sem seção permanente de fonte embaixo; só confirmação
// quando uma placa é identificada; sem placa, microfone direto.
// Tablet/PC: o verde acompanha a fonte realmente escolhida/ativa
// (antes a placa nascia verde mesmo escolhendo o microfone).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const i = html.indexOf(inicio);
  assert.ok(i > 0, inicio);
  const j = html.indexOf(fim, i);
  assert.ok(j > i, fim);
  return html.slice(i, j);
}
function elemento() {
  const classes = new Set();
  const el = {
    style: { setProperty() {} }, textContent: '', children: [], hidden: false,
    _ouvintes: {},
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle(c, v) { v ? classes.add(c) : classes.delete(c); return !!v; },
    },
    setAttribute(k, v) { el[k] = v; },
    contains: () => false, focus() {},
    appendChild(f) { el.children.push(f); return f; },
    addEventListener(t, fn) { (el._ouvintes[t] = el._ouvintes[t] || []).push(fn); },
    clicar() { (el._ouvintes.click || []).forEach(fn => fn()); },
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return el._html || ''; },
    set(v) { el._html = v; if (!v) el.children = []; },
  });
  return el;
}

function montar({ celular, dispositivos, erroPermissao }) {
  const els = {};
  const pedidos = [];
  let tracksParadas = 0;
  const ctx = {
    console, setTimeout, clearTimeout, performance,
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    document: {
      getElementById: id => els[id] || (els[id] = elemento()),
      createElement: () => elemento(),
      activeElement: null,
    },
    window: {
      isSecureContext: true,
      matchMedia: q => ({ matches: celular && /max-width:767px/.test(q) }),
    },
    navigator: { mediaDevices: {
      enumerateDevices: async () => dispositivos,
      addEventListener() {},
      getUserMedia: async (c) => {
        pedidos.push(c);
        if (erroPermissao) {
          const e = new Error('negada'); e.name = 'NotAllowedError'; throw e;
        }
        const id = c.audio.deviceId && c.audio.deviceId.exact;
        const track = {
          label: id ? 'Matribox II Pro USB Audio' : 'Microfone do aparelho',
          getSettings: () => ({ deviceId: id || 'mic' }),
          stop() { tracksParadas++; },
        };
        return { getTracks: () => [track], getAudioTracks: () => [track] };
      },
    } },
    showToast() {},
    _tunerAberto: false, _tunerAtivo: false, _tunerStream: null,
    _tunerCtx: null, _tunerAnalyser: null, _tunerRaf: null,
    _tunerFreqBuf: [], _tunerLastNote: '', _tunerLastCents: null,
    _tunerInst: 'guitar', _tunerTuning: 'standard', _tunerStringIdx: 0,
    _tunerMicGen: 0, _tunerCordasAfinadas: {}, _tunerUltimoSinal: 0,
    _tunerAutoNextCorda: null, _tunerFonteEscolha: null,
    _tunerFonteAtiva: null, _tunerFontesExternas: [],
    _tunerFonteRecusadaId: null, _tunerFonteQuerIniciar: false,
    _tunerDeviceChangeInstalado: false, _tunerFonteVerificacao: 0,
    _TUNER_INSTS: { guitar: { label: 'Guitarra', tunings: ['standard'] } },
    _TUNER_TUNING_LABELS: { standard: 'Padrão' },
    _TUNER_STRINGS: { guitar: { standard: [{ n: 'E2', f: 82.41 }] } },
    _fecharOutrosPaineis() {},
  };
  ctx.window.AudioContext = function () {
    return {
      state: 'running', sampleRate: 48000,
      resume: async () => {}, close: async () => {},
      createAnalyser: () => ({ fftSize: 0, getFloatTimeDomainData() {} }),
      createMediaStreamSource: () => ({ connect() {} }),
    };
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function toggleTuner(forceState)', '// ── Fim Afinador'), ctx);
  return { ctx, els, pedidos, paradas: () => tracksParadas };
}
const espera = () => new Promise(r => setTimeout(r, 0));
const COM_PLACA = [
  { kind: 'audioinput', deviceId: 'mic', label: 'Microfone do aparelho' },
  { kind: 'audioinput', deviceId: 'matribox-1', label: 'Matribox II Pro USB Audio' },
];
const SEM_PLACA = [COM_PLACA[0]];

test('celular sem placa: microfone direto, seção de fonte escondida', async () => {
  const { ctx, els, pedidos } = montar({ celular: true, dispositivos: SEM_PLACA });
  vm.runInContext('toggleTuner(true)', ctx);
  await espera(); await espera();
  assert.strictEqual(pedidos.length, 1, 'iniciou direto no microfone');
  assert.strictEqual(ctx._tunerAtivo, true);
  assert.strictEqual(els['tuner-fonte'].hidden, true,
    'sem seção permanente de fonte no celular');
});

test('celular com placa: confirmação aparece; escolher some a seção', async () => {
  const { ctx, els, pedidos } = montar({ celular: true, dispositivos: COM_PLACA });
  vm.runInContext('toggleTuner(true)', ctx);
  await espera(); await espera();
  assert.strictEqual(pedidos.length, 0, 'pergunta antes de capturar');
  assert.strictEqual(els['tuner-fonte'].hidden, false, 'confirmação visível');
  const botoes = els['tuner-fonte-acoes'].children;
  assert.strictEqual(botoes.length, 2);
  assert.ok(!botoes[0].className.includes('principal') &&
            !botoes[1].className.includes('principal'),
    'sem escolha, nenhum verde');
  botoes[1].clicar(); // microfone do aparelho
  await espera(); await espera();
  assert.strictEqual(ctx._tunerAtivo, true);
  assert.strictEqual(ctx._tunerFonteAtiva.tipo, 'aparelho');
  assert.strictEqual(els['tuner-fonte'].hidden, true,
    'escolheu: seção some do celular');
});

test('tablet: verde acompanha a fonte escolhida/ativa, trocar libera', async () => {
  const { ctx, els, paradas } = montar({ celular: false, dispositivos: COM_PLACA });
  vm.runInContext('toggleTuner(true)', ctx);
  await espera(); await espera();
  assert.strictEqual(els['tuner-fonte'].hidden, false, 'tablet mantém a seção');
  let botoes = els['tuner-fonte-acoes'].children;
  botoes[1].clicar(); // microfone do aparelho
  await espera(); await espera();
  botoes = els['tuner-fonte-acoes'].children;
  assert.ok(!botoes[0].className.includes('principal'),
    'placa NÃO fica verde ao escolher o microfone (bug)');
  assert.ok(botoes[1].className.includes('principal'),
    'microfone escolhido fica verde');
  assert.strictEqual(botoes[1]['aria-pressed'], 'true');
  assert.match(els['tuner-fonte-atual'].textContent, /Ouvindo:/);

  const antes = paradas();
  botoes[0].clicar(); // trocar para a placa
  await espera(); await espera();
  assert.ok(paradas() > antes, 'trocar libera a fonte anterior');
  botoes = els['tuner-fonte-acoes'].children;
  assert.ok(botoes[0].className.includes('principal'), 'placa ativa verde');
  assert.ok(!botoes[1].className.includes('principal'), 'microfone apaga');

  vm.runInContext('toggleTuner(false)', ctx);
  assert.strictEqual(ctx._tunerFonteAtiva, null, 'fechar libera a fonte');
  assert.strictEqual(ctx._tunerAtivo, false);
});

test('permissão negada: mensagem clara, sem fonte ativa fingida', async () => {
  const { ctx, els } = montar({
    celular: false, dispositivos: SEM_PLACA, erroPermissao: true,
  });
  vm.runInContext('toggleTuner(true)', ctx);
  await espera(); await espera();
  assert.strictEqual(ctx._tunerAtivo, false);
  assert.strictEqual(ctx._tunerFonteAtiva, null);
  assert.match(els['tuner-status'].textContent, /Permissão do microfone negada/);
});

test('vizinhos: botões pequenos do celular e cordas intactos', () => {
  assert.match(html, /@media \(max-width:767px\) \{[\s\S]*?\.tuner-string \{ min-width:42px; min-height:52px;/);
  assert.match(html, /\.tuner-fonte \{[^}]*position:sticky; bottom:0;/,
    'confirmação grudada embaixo no celular');
  assert.ok(html.includes('function _tunerACF'), 'detecção de pitch intacta');
});
