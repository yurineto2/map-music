'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('layout salvo é aplicado antes da primeira pintura, sem piscar', () => {
  const body = html.indexOf('<body id="app-body"');
  const splash = html.indexOf('id="ob-splash"');
  const trecho = html.slice(body, splash);
  assert.match(trecho, /localStorage\.getItem\('map_layout_secoes_v1'\) === 'cascata'/);
  assert.match(trecho, /'layout-secoes-cascata' : 'layout-secoes-grade'/);
  // nada de aplicar só depois do splash em tempo ocioso
  const apos = html.slice(html.indexOf('function _aposSplash()'), html.indexOf('function _sairSplash()'));
  assert.doesNotMatch(apos, /_aplicarLayoutSecoes/);
});

test('sem grade antiga competindo antes da classe de layout', () => {
  assert.doesNotMatch(html, /repeat\(auto-fill, minmax\(300px/);
  assert.doesNotMatch(html, /\.section-grid \{ grid-template-columns: 1fr 1fr; \}/);
  assert.match(html, /\.section-grid \{ display: grid; gap: 15px; width: 100%; min-width: 0; grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(html, /body\.layout-secoes-cascata \.section-grid \{ grid-template-columns: minmax\(0, 1fr\) !important; \}/);
  assert.match(html, /body\.layout-secoes-grade \.section-grid \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important;/);
});

test('preferência inválida cai para lado a lado e segmentados sincronizam na carga', () => {
  assert.match(html, /var _layoutSecoes = \(localStorage\.getItem\(_LAYOUT_SECOES_KEY\) === 'cascata'\) \? 'cascata' : 'grade';/);
  const definir = html.slice(html.indexOf('function definirLayoutSecoes'));
  assert.match(definir.slice(0, 500), /_aplicarLayoutSecoes\(\);\n\n\/\/ Girar o aparelho/);
  assert.doesNotMatch(html, /alternarLayoutSecoes/);
});
