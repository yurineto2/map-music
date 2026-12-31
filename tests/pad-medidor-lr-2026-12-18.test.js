// Micro ajuste — 2026-12-18: sai a exibição de pico/RMS (e o botão
// MEDIR) do painel de pads; entra medidor L/R real, barrinhas
// verde→amarelo→vermelho lendo a saída do barramento dos pads,
// só com o painel aberto. Fonte mono: L e R iguais.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('pico/RMS e MEDIR saíram, sem código morto', () => {
  assert.ok(!html.includes('pads-audio-meter'), 'display pico/RMS removido');
  assert.ok(!html.includes('atualizarMedidorAudio'), 'função do MEDIR removida');
  assert.ok(!html.includes('_mapAudioMeterRead'), 'leitura pico/RMS removida');
  assert.ok(!/>MEDIR</.test(html), 'botão MEDIR removido');
});

test('medidor L/R no cabeçalho, gradiente verde→amarelo→vermelho', () => {
  assert.ok(html.includes('id="pads-lr-l"') && html.includes('id="pads-lr-r"'),
    'barrinhas L e R');
  assert.ok(/\.pads-lr-fill \{[^}]*linear-gradient\(90deg, #0A9E6E 0 62%, #e8c33a 78%, #ff3e3e 100%\)/.test(html),
    'gradiente verde, amarelo, vermelho');
  assert.ok(html.includes('aria-label="Medidor de nível L e R dos pads"'),
    'rótulo acessível');
});

test('comportamento: lê L/R reais, mono espelha, fechar para e zera', () => {
  const ini = html.indexOf('let _padsLrMeter');
  const fim = html.indexOf('\nfunction _getPadsSpaceBus');
  assert.ok(ini > 0 && fim > ini, 'trecho do medidor existe');
  const codigo = html.slice(ini, fim);

  const fills = { 'pads-lr-l': { style: {} }, 'pads-lr-r': { style: {} } };
  const overlay = { classList: { contains: () => aberto } };
  let aberto = true;
  const sinais = [0.5, 0.25]; // L mais forte que R
  const analysers = sinais.map(v => ({
    fftSize: 0, smoothingTimeConstant: 1,
    connect() {},
    getFloatTimeDomainData(buf) { buf.fill(v); },
  }));
  let rafCb = null, cancelado = false;
  const ctx = {
    destination: {},
    createChannelSplitter: () => ({ connect() {} }),
    createGain: () => ({ gain: { value: 1 }, connect() {} }),
    createAnalyser: () => analysers.shift(),
  };
  const sandbox = {
    console, Math,
    document: { getElementById: id =>
      id === 'pads-overlay' ? overlay : (fills[id] || null) },
    requestAnimationFrame: cb => { rafCb = cb; return 7; },
    cancelAnimationFrame: () => { cancelado = true; },
    _getAudioCtx: () => ctx,
    _getPadsAudioBus: () => sandbox._padsAudioBus.input,
    _padsAudioBus: { ctx, input: {}, output: { connect() {} } },
  };
  vm.createContext(sandbox);
  vm.runInContext(codigo, sandbox);

  sandbox._padsLrIniciar();
  assert.ok(rafCb, 'loop do medidor ligado ao abrir');
  rafCb(1000);
  const corte = id => parseFloat(fills[id].style.clipPath.match(/inset\(0 ([\d.]+)%/)[1]);
  assert.ok(corte('pads-lr-l') < corte('pads-lr-r'),
    'L (0.5) enche mais que R (0.25): leitura real por canal');
  assert.ok(corte('pads-lr-l') > 0 && corte('pads-lr-l') < 30,
    'nível na escala −48..0 dB');

  // Mono: R em silêncio digital espelha o L.
  sinais[1] = 0;
  vm.runInContext('_padsLrMeter', sandbox).analysers[1]
    .getFloatTimeDomainData = buf => buf.fill(0);
  rafCb(2000);
  assert.strictEqual(corte('pads-lr-l'), corte('pads-lr-r'),
    'fonte mono: L e R iguais');

  // Fechar o painel: para o loop e zera as barrinhas.
  aberto = false;
  rafCb(3000);
  assert.ok(cancelado, 'loop cancelado ao fechar');
  assert.strictEqual(fills['pads-lr-l'].style.clipPath, 'inset(0 100% 0 0)');
  assert.strictEqual(fills['pads-lr-r'].style.clipPath, 'inset(0 100% 0 0)');
});

test('liga ao abrir e desliga ao fechar; volume corrigido preservado', () => {
  assert.ok(/function abrirPads\(\) \{[\s\S]*?_padsLrIniciar\(\);\n\}/.test(html),
    'abrirPads liga o medidor');
  assert.ok(/function fecharPads\(\) \{\n  _padsLrParar\(\);/.test(html),
    'fecharPads desliga o medidor');
  assert.ok(html.includes('margin-top: -6.5px') && html.includes('margin-top: -9.5px'),
    'bolinha do volume centrada (PR anterior) intacta');
  assert.ok(html.includes('onclick="fecharPads()"'), 'fechar intacto');
  assert.ok(html.includes('padsOitavaStep(-1)'), 'oitava intacta');
});
