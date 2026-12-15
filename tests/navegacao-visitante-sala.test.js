'use strict';
// Regressão 2026-12-15: anfitrião navegava (tablet), visitante não
// (celular) — nem aba principal nem Modo Show, sem ver o final.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('show no celular: contêiner fixo não estica com fit-content', () => {
  // a regra mobile que causava o defeito continua existindo fora do show
  assert.match(html, /\.main-layout \{[^}]*height: fit-content !important;/);
  // mas o contêiner do show vence: altura da tela, rolagem interna real
  assert.match(html, /body\.performance-mode \.main-layout \{[\s\S]*?position: fixed; inset: 0;[\s\S]*?height: auto !important; max-height: none !important;[\s\S]*?overflow-y: auto;[\s\S]*?touch-action: pan-y;/);
});

test('visitante rola livre na aba principal e no show', () => {
  assert.match(html, /body\.viewer-mode \.main-layout, body\.viewer-mode \.notes-section,\nbody\.viewer-mode \.section-grid, body\.viewer-mode \.song-part,\nbody\.viewer-mode \.part-conteudo \{ touch-action: pan-y; \}/);
  // pressionar nota não cancela o arrastar do visitante/show
  assert.match(html, /if \(!emShow && !isViewer\) \{\s*if \(editandoEsta\) e\.preventDefault\(\);/);
  // mover cancela o segurar (vira rolagem); segurar parado abre catálogo
  assert.match(html, /Math\.hypot\(e\.clientX - seg\.x, e\.clientY - seg\.y\) > 12/);
  assert.match(html, /_cifraSegurandoAbrir\(seg\); \}, 450\);/);
  // entrar na sala limpa trava residual de modal
  assert.match(html, /classList\.add\('viewer-mode'\);\s*try \{ _limparBodyStyles\(\); \} catch\(e\) \{\}/);
});

test('sincronização não rouba a posição nem corta o final', () => {
  assert.match(html, /_mesmaMusicaSala/);
  assert.match(html, /_layoutSala\.scrollTop = _scrollSala;/);
  assert.match(html, /window\.scrollTo\(0, _scrollSala\);/);
  // alturas recalculadas após reconstruir as seções do visitante
  const aplicar = html.slice(html.indexOf('function aplicarEstado(estado)'));
  assert.match(aplicar, /requestAnimationFrame\(function\(\) \{[\s\S]*?ta\.style\.height = ta\.scrollHeight \+ 'px';/);
});
