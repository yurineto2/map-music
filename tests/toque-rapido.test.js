'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('controles interativos não dão zoom nem selecionam no toque rápido', () => {
  // Regressão: botões apertados rápido ficavam "selecionados" e o A− do topo
  // dava zoom de toque duplo, porque faltava o padrão nos controles.
  assert.match(html, /button, \[role="button"\], a, summary, label, \[onclick\], select,[\s\S]*?touch-action: manipulation;[\s\S]*?-webkit-touch-callout: none;[\s\S]*?-webkit-user-select: none;[\s\S]*?user-select: none;/);
  assert.match(html, /button \*, \[role="button"\] \*, \[onclick\] \* \{[\s\S]*?user-select: none;/);
  assert.match(html, /-webkit-tap-highlight-color: transparent;/);
});

test('A−/A+ do topo do Modo Show tem a proteção explícita', () => {
  assert.match(html, /\.perf-font-btn \{[\s\S]*?touch-action: manipulation;[\s\S]*?user-select: none;[\s\S]*?\}/);
  assert.match(html, /class="perf-font-btn" onclick="perfFontAjustar\(-2\)"/);
});

test('pinça de zoom continua livre e campos/cifra seguem selecionáveis', () => {
  assert.doesNotMatch(html, /maximum-scale|user-scalable\s*=\s*no/);
  assert.match(html, /textarea \{[\s\S]*?-webkit-user-select: text;[\s\S]*?user-select: text;/);
});

test('foco por teclado continua visível', () => {
  assert.match(html, /button:focus-visible[\s\S]*?outline: 2px solid/);
});
