'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('três plataformas com escala de fonte proporcional', () => {
  assert.match(html, /:root \{ --fonte-escala: 1; \}/); // celular
  assert.match(html, /@media \(min-width: 641px\) and \(max-width: 900px\) \{\s+:root \{ --fonte-escala: 1\.12; \}/); // tablet retrato
  assert.match(html, /@media \(min-width: 901px\) and \(max-width: 1280px\) and \(orientation: landscape\) \{\s+:root \{ --fonte-escala: 1\.22; \}/); // tablet deitado
  assert.match(html, /@media \(min-width: 1281px\) \{\s+:root \{ --fonte-escala: 1\.15; \}/); // computador
});

test('tablet deitado aproveita a largura, sem ficar como celular', () => {
  const bloco = html.slice(html.indexOf('Tablet deitado: largura de verdade'));
  assert.match(bloco, /\.main-layout \{ max-width: none; padding-left: 24px; padding-right: 24px; \}/);
  assert.match(bloco, /body\.performance-mode \.main-layout \{ padding: 96px 3% 150px; \}/);
  assert.match(bloco, /body\.layout-secoes-grade \.song-part \{ --part-pad: 18px; \}/);
});

test('computador com largura máxima maior e colunas proporcionais', () => {
  assert.match(html, /\.main-layout \{ max-width: 1600px; \}/);
  assert.match(html, /body\.layout-secoes-grade \.section-grid \{ gap: 22px; \}/);
  // cascata 1 coluna cheia e lado a lado 2 colunas continuam valendo
  assert.match(html, /body\.layout-secoes-cascata \.section-grid \{ grid-template-columns: minmax\(0, 1fr\) !important; \}/);
  assert.match(html, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important;/);
});

test('fonte escolhida é multiplicada pela escala da plataforma', () => {
  const usos = html.match(/calc\(' \+ (size|showSize|_fontePartes) \+ 'px \* var\(--fonte-escala, 1\)\)/g) || [];
  assert.ok(usos.length >= 5, 'cifra, show e título usam a escala: ' + usos.length);
});

test('girar/redimensionar recalcula a altura das cifras', () => {
  assert.match(html, /window\.addEventListener\('resize', function\(\) \{[\s\S]{0,200}_aplicarLayoutSecoes\(\); \}, 150\);/);
});
