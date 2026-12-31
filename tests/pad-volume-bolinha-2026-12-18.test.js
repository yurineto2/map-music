// Correção — 2026-12-18: bolinha verde do volume dos pads ficava
// abaixo da linha no iPad. No Safari/WebKit, o thumb de um
// input[type=range] customizado só centra no trilho com
// margin-top = (altura do trilho − altura da bolinha) / 2 —
// faltava aqui (o slider de rolagem do Show já tinha). No tablet
// deitado, a altura do controle ainda encolhia para 8px.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function regra(seletor, desde = 0) {
  const i = html.indexOf('\n' + seletor + ' {', desde);
  assert.ok(i > 0, 'regra ' + seletor + ' existe');
  return html.slice(i, html.indexOf('}', i));
}
function px(regraCss, prop) {
  const m = regraCss.match(new RegExp(prop + ':\\s*(-?[\\d.]+)px'));
  assert.ok(m, prop + ' em px');
  return parseFloat(m[1]);
}

test('bolinha centrada no trilho (celular e retrato): (5 − 18) / 2', () => {
  const trilho = px(regra('.pads-vol-slider::-webkit-slider-runnable-track'), 'height');
  const bolinha = regra('.pads-vol-slider::-webkit-slider-thumb');
  const altura = px(bolinha, 'height');
  assert.strictEqual(px(bolinha, 'margin-top'), (trilho - altura) / 2,
    'margin-top centra a bolinha na linha');
  assert.ok(bolinha.includes('background: #0A9E6E'), 'bolinha continua verde');
});

test('tablet deitado/PC: bolinha maior centrada e alvo de toque de 44px', () => {
  const i = html.indexOf('@media (min-width: 700px) and (orientation: landscape)');
  assert.ok(i > 0, 'media do tablet deitado existe');
  const slider = regra('  .pads-vol-slider', i);
  assert.strictEqual(px(slider, 'height'), 44, 'altura de toque não encolhe');
  const bolinha = regra('  .pads-vol-slider::-webkit-slider-thumb', i);
  assert.strictEqual(px(bolinha, 'height'), 24, 'bolinha maior no tablet');
  assert.strictEqual(px(bolinha, 'margin-top'), (5 - 24) / 2,
    'margin-top centra a bolinha maior na linha');
});

test('volume continua real: arrastar altera, mostra % e salva', () => {
  assert.ok(html.includes('oninput="atualizarVolumePads(this.value)"'),
    'slider ligado ao volume');
  assert.ok(html.includes("localStorage.setItem('map_pads_vol_v1'"),
    'volume persiste');
  assert.ok(html.includes('node.masterGain.gain.linearRampToValueAtTime'),
    'volume chega no áudio dos pads');
});

test('vizinhos do painel intactos: oitava, fechar, notas e timbres', () => {
  assert.ok(html.includes('padsOitavaStep(-1)') && html.includes('padsOitavaStep(1)'),
    'botões de oitava intactos');
  assert.ok(html.includes('onclick="fecharPads()"'), 'fechar intacto');
  assert.ok(html.includes('id="pads-grid"'), 'grade de notas intacta');
  assert.ok(html.includes("setPadType('motion',this)"), 'pad Motion presente');
  assert.ok(html.includes("setPadType('local',this)"), 'Pad Local presente');
  // O outro slider customizado já estava centrado e não foi tocado.
  assert.ok(/\.scroll-slider::-webkit-slider-thumb \{[^}]*margin-top:-10px/.test(html),
    'slider de rolagem do Show segue centrado');
});
