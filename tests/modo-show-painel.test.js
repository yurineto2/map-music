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
  assert.match(html, /function alternarLayoutSecoes\(\)/);
});
