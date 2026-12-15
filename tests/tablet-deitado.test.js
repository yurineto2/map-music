'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('aba principal sem grade morta: uma coluna cheia em qualquer largura', () => {
  // A grade 280px 1fr 300px espremia a cifra na 1ª coluna no tablet deitado.
  assert.doesNotMatch(html, /grid-template-columns:\s*280px/);
  assert.match(html, /\.main-layout \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(html, /\.notes-section \{ min-width: 0; width: 100%;/);
});

test('tablet deitado usa a largura útil; cascata 1 coluna, lado a lado 2', () => {
  const bloco = html.slice(html.indexOf('Tablet deitado: largura de verdade'));
  assert.match(bloco, /\.main-layout \{ max-width: none; padding-left: 24px; padding-right: 24px; \}/);
  assert.match(html, /body\.layout-secoes-cascata \.section-grid \{ grid-template-columns: 1fr !important; \}/);
  assert.match(html, /body\.layout-secoes-grade \.section-grid \{\s+grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important;/);
});

test('rolagem vertical livre sobre a cifra fora do show', () => {
  assert.match(html, /\.main-layout \{[^}]*touch-action: pan-y; \}/);
  assert.match(html, /\.section-grid, \.song-part \{ touch-action: pan-y; \}/);
  // overflow-x: clip não cria contêiner que trave a rolagem do documento.
  assert.match(html, /html, body \{ max-width: 100%; overflow-x: hidden; overflow-x: clip; \}/);
  // Modo Show mantém o contêiner próprio de rolagem.
  assert.match(html, /body\.performance-mode \.main-layout \{\s+position: fixed; inset: 0;/);
});

test('painéis de configuração: Fonte dos títulos em cima, Letra da cifra embaixo', () => {
  for (const [inicio, fim] of [['id="cifra-config-panel"', 'id="cifra-config-btn"'],
                               ['Configurações do show', 'id="mode-show-btn"']]) {
    const painel = html.slice(html.indexOf(inicio), html.indexOf(fim));
    const fonte = painel.indexOf('Fonte dos títulos');
    const letra = painel.indexOf('Letra da cifra');
    assert.ok(fonte !== -1 && letra !== -1 && fonte < letra, inicio);
    // controles vizinhos intactos
    assert.match(painel, /Layout das seções/);
  }
});
