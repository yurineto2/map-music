'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// Especificidade (classes/atributos/pseudo-classes, elementos) de um seletor simples
function especificidade(sel) {
  const classes = (sel.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)(?!not\()[\w-]+/g) || []).length;
  const elementos = (sel.replace(/\.[\w-]+|\[[^\]]+\]|::?[\w-]+(\([^)]*\))?/g, ' ')
    .match(/(^|[\s>+~])([a-zA-Z][\w-]*)/g) || []).length;
  return [classes, elementos];
}
function maior(a, b) { return a[0] !== b[0] ? a[0] > b[0] : a[1] > b[1]; }

test('fonte dos títulos vence a regra anti-zoom de 16px no celular', () => {
  // Regra anti-zoom do iOS (PR do zoom): input com vários :not() tem
  // especificidade alta e vencia '.part-title-input { font-size: Xpx !important }',
  // travando os títulos em 16px em telas <= 820px.
  const antiZoom = html.match(/@media \(max-width: 820px\) \{\s*([^{]+)\{\s*font-size: 16px !important;/);
  assert.ok(antiZoom, 'regra anti-zoom presente');
  const selAntiZoom = antiZoom[1].split(',')[0].trim();

  const aplicar = html.match(/function _aplicarTituloFonte\(size\) \{([\s\S]*?)\n\}/);
  assert.ok(aplicar, '_aplicarTituloFonte presente');
  const selTitulo = aplicar[1].match(/var sel = '([^']+)'/) ||
    aplicar[1].match(/el\.textContent = '([^'{]+)\{ font-size: '/);
  assert.ok(selTitulo, 'seletor dinâmico dos títulos presente');
  assert.ok(
    maior(especificidade(selTitulo[1].trim()), especificidade(selAntiZoom)),
    `seletor dos títulos (${selTitulo[1].trim()}) precisa vencer o anti-zoom (${selAntiZoom})`
  );
});

test('ao editar o título, fonte mínima de 16px evita o zoom do iOS', () => {
  assert.match(html, /sel \+ ':focus \{ font-size: max\(16px, calc\('/);
});

test('títulos funcionam nos dois painéis e persistem', () => {
  assert.match(html, /id="titulo-font-val"/);
  assert.match(html, /id="titulo-font-val-show"/);
  assert.match(html, /function _tituloFontSincLabel\(\) \{[\s\S]*?titulo-font-val'[\s\S]*?titulo-font-val-show'/);
  assert.match(html, /localStorage\.setItem\(_TITULO_FONTE_KEY, String\(_tituloFonte\)\)/);
});

test('valor salvo inválido não trava o ajuste dos títulos', () => {
  assert.match(html, /isNaN\(_tituloFonte\)/);
});
