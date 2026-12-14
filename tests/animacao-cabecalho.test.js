'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function bloco(seletor) {
  const i = html.indexOf(seletor);
  assert.ok(i >= 0, seletor + ' presente');
  const ini = html.indexOf('{', i);
  const fim = html.indexOf('}', ini);
  return html.slice(ini, fim).replace(/\/\*[\s\S]*?\*\//g, '');
}

test('feixe do logo anima sem camada GPU que congela no tablet', () => {
  // A proteção antiga contra o congelamento no Safari só valia até
  // 640px; no tablet o logo mantinha will-change/translateZ e o feixe
  // de luz (background-position + background-clip:text) não animava.
  const logo = bloco('\n.logo-shimmer {');
  assert.match(logo, /animation: logoBeam 8s linear infinite/);
  assert.match(logo, /background-clip: text/);
  assert.doesNotMatch(logo, /will-change|translateZ/);
  assert.match(logo, /display: inline-block/);
});

test('tema claro também não força camada GPU no logo', () => {
  const claro = bloco('body.theme-light .logo-shimmer {');
  assert.match(claro, /animation: shimmer 4s linear infinite/);
  assert.doesNotMatch(claro, /will-change|translateZ/);
});

test('nenhuma regra limita a animação do logo a telas de celular', () => {
  assert.doesNotMatch(html, /@media \(max-width: 640px\) \{\s*\.app-header \.logo-shimmer/);
});

test('movimento reduzido para o feixe e a faixa LED do cabeçalho', () => {
  assert.match(html, /@media \(prefers-reduced-motion: reduce\) \{\s*\.logo-shimmer,\s*\.app-header::after \{\s*animation: none !important;/);
  assert.match(html, /\.app-header::after \{[^}]*animation: ledRun 10s linear infinite/);
});
