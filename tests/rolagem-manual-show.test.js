'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('rolagem manual vertical liberada sobre a cifra no show', () => {
  assert.match(html, /body\.performance-mode \{ overflow-y: auto; touch-action: pan-y; \}/);
  assert.match(html, /body\.performance-mode \.song-part \{ touch-action: pan-y; \}/);
  // título da seção não captura o toque no show; opções/ações só do anfitrião/solo
  assert.match(html, /body\.performance-mode \.song-part \.part-title-input \{ pointer-events: none; \}/);
  assert.match(html, /body\.performance-mode\.viewer-mode \.song-part \.part-opcoes-btn/);
  assert.match(html, /body\.performance-mode \.chord-area \{ pointer-events: none; overflow: hidden; \}/);
});

test('entrar no show limpa trava residual, foco e recalcula alturas (host, solo e visitante)', () => {
  assert.match(html, /function _prepararRolagemManualShow\(\) \{[\s\S]*?_limparBodyStyles\(\)[\s\S]*?document\.activeElement\.blur\(\)[\s\S]*?ta\.scrollHeight/);
  const chamadas = html.match(/_prepararRolagemManualShow\(\);/g) || [];
  assert.ok(chamadas.length >= 3, 'visitante, anfitrião/solo e aplicarEstado');
  // automática continua desativada por padrão
  assert.match(html, /_rolagemParar\(\); \/\/ show começa com a rolagem desativada/);
});
