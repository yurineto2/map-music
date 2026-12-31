// Pad Motion (1.4.23, 2026-12-31): Netinho mandou apagar todos os
// pads sintetizados do Map Music e colocar só o pad do PlayTracks
// (Motion), deixando o Pad Local. Música/evento salvo com timbre
// antigo abre no Motion na mesma nota/volume/oitava.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

function trecho(inicio, fim) {
  const a = html.indexOf(inicio);
  assert.ok(a >= 0, 'trecho encontrado: ' + inicio);
  const b = html.indexOf(fim, a);
  assert.ok(b > a, 'fim do trecho: ' + fim);
  return html.slice(a, b);
}

test('só Motion + Pad Local nas superfícies', () => {
  assert.ok(html.includes("const _PAD_TIPOS = ['motion','local'];"));
  assert.ok(html.includes("let padTipoAtual = 'motion';"));
  assert.ok(html.includes("setPadType('motion',this)"), 'aba Motion no painel');
  assert.ok(html.includes("setPadType('local',this)"), 'aba Pad Local no painel');
  for (const antigo of ['worship', 'shimmer', 'vocalair', 'analogwarm', 'cinematic']) {
    assert.ok(!html.includes("setPadType('" + antigo + "'"), 'sem aba ' + antigo);
    assert.ok(!html.includes("padTipoAtual === '" + antigo + "'"), 'sem síntese ' + antigo);
  }
  for (const nome of ['Worship Wide', 'Shimmer Cloud', 'Vocal Air', 'Analog Warmth', 'Cinematic Rise']) {
    assert.ok(!html.includes(nome), 'sem texto ' + nome);
  }
  // Seletores de salvar/editar e Buscar tom leem da mesma lista.
  assert.ok(html.includes('_PAD_TIPOS.map(tipo =>'), 'seletor salvar/editar da lista única');
  assert.ok(html.includes("? _PAD_TIPOS : ['motion','local'];"), 'Buscar tom só Motion/Pad Local');
});

test('migração: timbre antigo vira Motion, Pad Local continua', () => {
  const codigo = trecho('const _PAD_TIPOS =', '\nfunction _padTipoEfetivo()');
  const sandbox = { console };
  vm.createContext(sandbox);
  vm.runInContext(codigo + '\nthis._v = _padTipoValido;', sandbox);
  for (const antigo of ['worship', 'shimmer', 'vocalair', 'analogwarm', 'cinematic']) {
    assert.strictEqual(sandbox._v(antigo), 'motion', antigo + ' -> motion');
  }
  assert.strictEqual(sandbox._v('motion'), 'motion');
  assert.strictEqual(sandbox._v('local'), 'local');
  assert.strictEqual(sandbox._v(''), '');
  assert.strictEqual(sandbox._v(undefined), '');
  assert.strictEqual(sandbox._v('outro'), '');
});

test('arquivo Motion: 12 notas C..B, Opus válido, tamanhos reais', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'pads', 'motion.js'), 'utf8');
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(js, sandbox);
  const dados = sandbox.window.__MM_MOTION_PADS;
  const notas = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  assert.deepStrictEqual(Object.keys(dados), notas);
  let total = 0;
  for (const nota of notas) {
    const raw = Buffer.from(dados[nota], 'base64');
    total += raw.length;
    assert.strictEqual(raw.subarray(0, 4).toString('latin1'), 'OggS', nota + ' é Ogg/Opus');
    assert.ok(raw.length > 100000 && raw.length < 200000,
      nota + ' tamanho de loop de 24s: ' + raw.length);
  }
  assert.strictEqual(total, 1858505, 'mesmo conjunto do PlayTracks');
});

test('tocar Motion: loop, fade, oitava por playbackRate, cache offline', () => {
  assert.ok(html.includes("s.src = '/pads/motion.js';"), 'carrega sob demanda');
  assert.ok(html.includes('source.loop = true'), 'loop contínuo');
  assert.ok(html.includes('source.playbackRate.value = Math.pow(2, padsOitava - 3)'),
    'oitava sem trocar a nota');
  assert.ok(html.includes('node.isLocal||node.isMotion'), 'parar com fade');
  assert.ok(html.includes('const fade=node.isMotion?1.4:1.1'), 'fade do Motion');
  assert.ok(html.includes('_getPadsAudioBus(ctx)'), 'barramento do medidor L/R');
  assert.ok(sw.includes("url.pathname === '/pads/motion.js'"), 'SW guarda p/ offline');
});

test('Pad Local intacto', () => {
  assert.ok(html.includes('async function padsLocalTocar(el)'), 'tocar local existe');
  assert.ok(html.includes('padsLocalCriarBanco()'), 'bancos locais existem');
  assert.ok(html.includes("if (padTipoAtual === 'local') { padsLocalTocar(el); return; }"),
    'iniciarPad desvia p/ local');
});

test('versão 1.4.23 com notas detalhadas PT/EN/ES', () => {
  assert.ok(html.includes("const APP_VERSION = '1.4.23';"));
  const bloco = trecho("'1.4.23': {", "'1.4.22': {");
  for (const idioma of ['pt:', 'en:', 'es:']) {
    assert.ok(bloco.includes(idioma), 'notas ' + idioma);
  }
  assert.ok(bloco.includes('Motion') && bloco.includes('Pad Local'));
  assert.ok(bloco.includes('lancadaEm:'), 'data de lançamento p/ baseline');
});
