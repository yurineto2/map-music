'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

test('aba principal sem grade morta: uma coluna cheia em qualquer largura', () => {
  // A grade 280px 1fr 300px espremia a cifra na 1ª coluna no tablet deitado.
  assert.doesNotMatch(html, /grid-template-columns:\s*280px/);
  assert.match(html, /\.main-layout \{ touch-action: pan-y pinch-zoom; overscroll-behavior-x: none; display: grid; grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(html, /\.notes-section \{ min-width: 0; width: 100%;/);
});

test('tablet deitado usa a largura útil; cascata 1 coluna, lado a lado 2', () => {
  const bloco = html.slice(html.indexOf('Tablet deitado: largura de verdade'));
  assert.match(bloco, /\.main-layout \{ max-width: none; padding-left: 24px; padding-right: 24px; \}/);
  assert.match(html, /body\.layout-secoes-cascata \.section-grid \{ grid-template-columns: minmax\(0, 1fr\) !important; \}/);
  assert.match(html, /body\.layout-secoes-grade \.section-grid \{\s+grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important;/);
});

test('rolagem vertical livre sobre a cifra fora do show', () => {
  assert.match(html, /\.main-layout \{ touch-action: pan-y pinch-zoom;[^}]*\}/);
  assert.match(html, /\.section-grid, \.song-part \{ touch-action: pan-y; \}/);
  // overflow-x: clip não cria contêiner que trave a rolagem do documento.
  assert.match(html, /html, body \{ max-width: 100%; overflow-x: hidden; overflow-x: clip; overscroll-behavior-x: none; \}/);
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

test('grade das seções ocupa a largura: sem coluna implícita do conteúdo', () => {
  // Fotos 2026-12-15 após o PR #96: seções ~30% na esquerda. A base da
  // grade precisa nascer 100% com coluna minmax(0,1fr), e cada seção
  // esticar na coluna — cascata cheia, lado a lado 2 colunas cheias.
  assert.match(html, /\.section-grid \{ display: grid; gap: 15px; width: 100%; min-width: 0; grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(html, /\.song-part \{\s+--part-pad: 15px;\s+width: 100%; min-width: 0; box-sizing: border-box;/);
  assert.match(html, /\.main-layout \{[^}]*justify-items: stretch;/);
  assert.match(html, /\.notes-section \{ min-width: 0; width: 100%; justify-self: stretch;/);
});

test('versão nova chega ao tablet: aviso a todas as janelas e checagem periódica', () => {
  // resultingClientId vazio deixava o tablet na versão antiga espremida.
  assert.match(sw, /map-music-shell-v9/);
  assert.match(sw, /clients\.matchAll\(\{ type: 'window', includeUncontrolled: true \}\)/);
  assert.doesNotMatch(sw, /resultingClientId/);
  // Página recarrega só quando seguro, nunca editando/show/sala/rascunho.
  assert.match(html, /function _mmSeguroRecarregar\(\)/);
  assert.match(html, /focado\.tagName === 'TEXTAREA'/);
  // App aberto por horas checa HTML ao voltar/online e a cada 2 min.
  assert.match(html, /visibilitychange[\s\S]{0,200}checar\(\)/);
  assert.match(html, /VERIFICAR_SHELL/);
  assert.match(html, /2 \* 60 \* 1000/);
});
