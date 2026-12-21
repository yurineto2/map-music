'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('painel do Modo Show tem fechar explícito e toque fora fecha', () => {
  assert.match(html, /class="tp-close"[^>]*onclick="fecharTeleprompter\(\)"/);
  assert.match(html, /function fecharTeleprompter\(\)/);
  assert.match(html, /closest\('\.teleprompter-panel'\)/);
  assert.match(html, /Configurações do show/);
});

test('controles do Modo Show têm alvos de toque confortáveis', () => {
  assert.match(html, /\.tp-gear-btn \{[^}]*width: 48px; height: 48px;/s);
  assert.match(html, /\.tp-adj-btn \{ width:44px; height:44px;/);
  assert.match(html, /\.tp-close \{ width:44px; height:44px;/);
  assert.match(html, /\.tp-seg-btn \{ min-height:44px;/);
  assert.match(html, /scroll-slider::-webkit-slider-thumb \{[^}]*width:24px; height:24px;/s);
});

test('rolagem, letra e layout segmentado preservam handlers e preferências', () => {
  assert.match(html, /id="scroll-speed"[^>]*oninput=/);
  assert.match(html, /onclick="stopScroll\(\)"/);
  assert.match(html, /onclick="perfFontAjustar\(-2\)"/);
  assert.match(html, /onclick="_tituloFontAjustar\(-1\)"/);
  assert.match(html, /id="layout-seg-cascata"[^>]*onclick="definirLayoutSecoes\('cascata'\)"/);
  assert.match(html, /id="layout-seg-grade"[^>]*onclick="definirLayoutSecoes\('grade'\)"/);
  assert.match(html, /_LAYOUT_SECOES_KEY = 'map_layout_secoes_v1'/);
  assert.doesNotMatch(html, /function alternarLayoutSecoes/); // função morta removida
});

test('lado a lado força 2 colunas no Modo Show, inclusive no celular', () => {
  // Regressão: sem regra própria, a media query mobile forçava 1 coluna
  // e o botão "Lado a lado" não tinha efeito visível em retrato.
  assert.match(html, /body\.layout-secoes-grade \.section-grid \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important;/);
  assert.match(html, /classList\.toggle\('layout-secoes-grade', _layoutSecoes !== 'cascata'\)/);
  assert.match(html, /body\.layout-secoes-cascata \.section-grid \{ grid-template-columns: minmax\(0, 1fr\) !important; \}/);
});

test('trocar o layout recalcula a altura das cifras', () => {
  const aplicar = html.slice(html.indexOf('function _aplicarLayoutSecoes()'));
  assert.match(aplicar.slice(0, 1600), /querySelectorAll\('\.chord-area'\)/);
  assert.match(aplicar.slice(0, 1600), /ta\.scrollHeight/);
});

test('Parar zera a rolagem e o botão de diminuir não a religa', () => {
  assert.match(html, /id="scroll-speed" min="0" max="100"/);
  assert.match(html, /var novo = Math\.min\(100, Math\.max\(0, cur \+ dir\)\);/);
});
