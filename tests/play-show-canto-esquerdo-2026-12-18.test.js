// Play do pad no Modo Show — 2026-12-18: no centro ele ficava quase
// junto do botão de sair do show (canto inferior direito). Netinho
// pediu o canto inferior esquerdo, longe do sair, em celular, tablet
// e PC; principal/tablet aprovados não mudam. O SALA do anfitrião,
// que morava nesse canto no Show, empilha logo acima do play.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('Show: play no canto inferior esquerdo, vermelho, firme, safe-area', () => {
  const regra = html.match(/body\.performance-mode \.btn-pad-play \{([^}]*)\}/);
  assert.ok(regra, 'regra do play no Show existe');
  assert.match(regra[1], /left: max\(16px, env\(safe-area-inset-left/);
  assert.match(regra[1], /bottom: calc\(12px \+ env\(safe-area-inset-bottom/);
  assert.match(regra[1], /transform: none/);
  assert.match(regra[1], /color: #ff4d4d/, 'vermelho do Show preservado');
  assert.match(html, /body\.performance-mode \.btn-pad-play:active \{ transform: none; \}/,
    'pressionar não desliza o botão no canto');
  // Sair do show continua no canto inferior direito, longe do play.
  assert.match(html, /\.mode-show-container \{[^}]*right: max\(var\(--acoes-margem\)/);
});

test('Show: SALA do anfitrião empilha acima do play, sem sobrepor', () => {
  assert.match(html, /body\.performance-mode #sala-fab\{bottom:calc\(88px/);
  assert.match(html, /body\.performance-mode #sala-painel\{bottom:calc\(144px/);
  // Fora do Show, SALA segue onde estava.
  assert.match(html, /#sala-fab\{position:fixed;left:16px;bottom:calc\(96px/);
});

test('principal intacta: centro verde, celular compacto na fileira', () => {
  assert.match(html, /\.btn-pad-play \{[^}]*left: 50%; transform: translateX\(-50%\)/);
  assert.match(html, /\.btn-pad-play \{[^}]*color: #2ee6a8/);
  assert.match(html, /\.toolbar-central \.btn-pad-play \{[^}]*width: 44px; height: 44px/);
});
