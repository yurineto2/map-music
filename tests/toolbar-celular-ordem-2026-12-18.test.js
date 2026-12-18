// Toolbar do celular — 2026-12-18: ordem exata troca de tom, capo,
// metrônomo e pad por último. O play fica fixo na fileira como os
// vizinhos (rola e some junto, sem aparecer por trás do cabeçalho) e
// com aparência normal, sem apagado. Tablet/PC e Show preservados.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function blocoCelular() {
  const ini = html.indexOf('Celular: o play sai do meio');
  assert.ok(ini > 0, 'regra do celular existe');
  const fim = html.indexOf('/* Seletor do tom do pad', ini);
  assert.ok(fim > ini, 'bloco do celular fechado');
  return html.slice(ini, fim);
}

test('ordem exata no celular: tom, capo, metrônomo, pad', () => {
  const b = blocoCelular();
  assert.ok(b.includes('@media (max-width: 640px)'), 'só breakpoint celular');
  assert.ok(/\.toolbar-central \.tool-group \{ order: 1; \}/.test(b), '1º troca de tom');
  assert.ok(/\.toolbar-central #editor-capo-select-btn \{ order: 2; \}/.test(b), '2º capo');
  assert.ok(/\.toolbar-central #metro-fab-btn \{ order: 3; \}/.test(b), '3º metrônomo');
  assert.ok(/\.toolbar-central \.btn-pad-play \{\s+order: 4;/.test(b), '4º pad, por último');
});

test('play some junto ao rolar: sem z-index vazando sobre o cabeçalho', () => {
  const b = blocoCelular();
  assert.ok(/\.toolbar-central \.btn-pad-play \{[^}]*position: static/.test(b),
    'na fileira, rola com o conteúdo como os vizinhos');
  assert.ok(/\.toolbar-central \.btn-pad-play \{[^}]*z-index: auto/.test(b),
    'sem o z-index 2100 herdado do botão central');
  assert.ok(/\.app-header \{[^}]*position: sticky; top: 0; z-index: 1000/.test(html),
    'cabeçalho fixo continua por cima ao rolar');
});

test('aparência normal no celular, sem apagado nem transparente excessivo', () => {
  const b = blocoCelular();
  assert.ok(/\.toolbar-central \.btn-pad-play \{[^}]*opacity: 1/.test(b), 'opacidade cheia');
  assert.ok(/\.toolbar-central \.btn-pad-play \{[^}]*background: rgba\(10,158,110,0\.09\)/.test(b),
    'mesmo fundo do metrônomo vizinho');
  assert.ok(/\.toolbar-central \.btn-pad-play\.sem-pad \{[^}]*opacity: 1/.test(b),
    'sem pad também normal, não apagado');
  assert.ok(!b.includes('radial-gradient'), 'sem fundo translúcido do botão central');
});

test('vizinhos preservados: tablet/PC centro, Show canto esquerdo vermelho', () => {
  assert.ok(/\.btn-pad-play \{[^}]*position: fixed; left: 50%[^}]*width: 64px; height: 64px/.test(html),
    'tablet/PC: central aprovado intacto');
  assert.ok(/body\.performance-mode \.btn-pad-play \{[^}]*left: max\(16px[^}]*color: #ff4d4d/.test(html),
    'Show: canto inferior esquerdo vermelho intacto');
  assert.ok(html.includes('onpointerdown="_padPlayPressInicio(event)"') &&
            html.includes('onclick="_padPlayClique(event)"'),
    'tocar play/pausa e segurar painel preservados');
});
