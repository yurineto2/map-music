'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('tela da cifra tem botão único de configuração, sem pílulas pequenas', () => {
  assert.doesNotMatch(html, /id="cifra-font-ctrl"/);
  assert.doesNotMatch(html, /id="titulo-font-ctrl"/);
  assert.match(html, /id="cifra-config-btn"[^>]*onclick="toggleConfigCifra\(\)"/);
  assert.match(html, /#cifra-config-btn \{ width:48px; height:48px;/);
  assert.match(html, /Configurações da cifra/);
});

test('painel da cifra tem X, toque fora fecha e alvos de 44px', () => {
  assert.match(html, /class="cc-close"[^>]*onclick="fecharConfigCifra\(\)"/);
  assert.match(html, /closest\('#cifra-config-wrap'\)/);
  assert.match(html, /\.cc-adj-btn \{ width:44px; height:44px;/);
  assert.match(html, /\.cc-close \{ width:44px; height:44px;/);
});

test('letra e títulos preservam handlers, valores e preferências', () => {
  assert.match(html, /onclick="_cifraFontAjustar\(-1\)"/);
  assert.match(html, /onclick="_cifraFontAjustar\(\+1\)"/);
  assert.match(html, /onclick="_tituloFontAjustar\(-1\)"/);
  assert.match(html, /onclick="_tituloFontAjustar\(\+1\)"/);
  assert.match(html, /id="cifra-font-val"/);
  assert.match(html, /id="titulo-font-val"/);
  assert.match(html, /_TITULO_FONTE_KEY = 'map_fonte_titulo_v1'/);
});

test('painel some no Modo Show; no viewer fica para fonte pessoal e salvar cifra', () => {
  assert.match(html, /body\.performance-mode #cifra-config-wrap,/);
  assert.ok(!html.includes('body.viewer-mode #cifra-config-wrap { display: none; }'));
});
