'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('engrenagem da cifra (aba principal) tem Cascata | Lado a lado', () => {
  const painel = html.slice(html.indexOf('id="cifra-config-panel"'), html.indexOf('id="cifra-config-btn"'));
  assert.match(painel, /Layout das seções/);
  assert.match(painel, /id="layout-cifra-seg-cascata"[^>]*onclick="definirLayoutSecoes\('cascata'\)"[^>]*>Cascata</);
  assert.match(painel, /id="layout-cifra-seg-grade"[^>]*onclick="definirLayoutSecoes\('grade'\)"[^>]*>Lado a lado</);
  assert.match(html, /\.cc-seg-btn \{ min-height:44px;/);
  assert.match(html, /\.cc-seg-btn\.ativo \{/);
});

test('layout vale fora do show: cascata 1 coluna cheia, lado a lado 2 colunas', () => {
  assert.match(html, /body\.layout-secoes-cascata \.section-grid \{ grid-template-columns: minmax\(0, 1fr\) !important; \}/);
  assert.match(html, /body\.layout-secoes-grade \.section-grid \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important;/);
  assert.match(html, /body\.layout-secoes-grade \.song-part \{ min-width: 0;/);
  // sem regra presa ao Modo Show (era o que impedia a aba principal)
  assert.doesNotMatch(html, /body\.performance-mode\.layout-secoes-(cascata|grade) \.section-grid/);
});

test('mesma preferência sincroniza aba principal e show e persiste', () => {
  assert.match(html, /_LAYOUT_SECOES_KEY = 'map_layout_secoes_v1'/);
  assert.match(html, /\['layout-seg-cascata', 'layout-seg-grade'\],\s*\['layout-cifra-seg-cascata', 'layout-cifra-seg-grade'\]/);
  const definir = html.slice(html.indexOf('function definirLayoutSecoes'));
  assert.match(definir.slice(0, 300), /localStorage\.setItem\(_LAYOUT_SECOES_KEY, _layoutSecoes\)/);
  // abrir a engrenagem da cifra reflete a escolha atual
  assert.match(html, /_tituloFontSincLabel\(\); if \(typeof _aplicarLayoutSecoes === 'function'\) _aplicarLayoutSecoes\(\);/);
});
