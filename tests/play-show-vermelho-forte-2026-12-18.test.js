'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function regra(seletor) {
  const m = html.match(new RegExp(seletor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([^}]*)\\}'));
  assert.ok(m, 'regra existe: ' + seletor);
  return m[1];
}

test('Show: fundo transparente, borda/ícone/nota vermelhos fortes', () => {
  const play = regra('body.performance-mode .btn-pad-play');
  // Fundo continua transparente: nota atrás aparece.
  assert.match(play, /background: radial-gradient\(circle at 50% 32%, rgba\(59,18,18,0\.30\), rgba\(26,7,7,0\.16\) 72%\)/);
  // Borda e cor fortes, sem opacidade apagada.
  assert.match(play, /border: 2px solid #ff3e3e/);
  assert.match(play, /color: #ff4d4d/);
  assert.match(play, /opacity: 1/);
  assert.match(play, /left: max\(16px/, 'canto inferior esquerdo preservado');
  const icone = regra('body.performance-mode .btn-pad-play .pad-play-icone');
  assert.match(icone, /drop-shadow\(0 0 6px rgba\(255,62,62,0\.9\)\)/);
  const nota = regra('body.performance-mode .btn-pad-play .pad-play-nota');
  assert.match(nota, /color: #ff5a5a/);
  assert.match(nota, /text-shadow: 0 0 8px rgba\(255,62,62,0\.95\)/);
});

test('Show: tocando e sem-pad também não apagam', () => {
  const tocando = regra('body.performance-mode .btn-pad-play.tocando');
  assert.match(tocando, /border-color: #ff2e2e/);
  const semPad = regra('body.performance-mode .btn-pad-play.sem-pad');
  assert.match(semPad, /opacity: 1/);
  assert.match(semPad, /border-color: rgba\(255,62,62,0\.9\)/);
  assert.doesNotMatch(semPad, /0\.3\)|0\.55\)/, 'nada de vermelho apagado');
});

test('principal do celular normal e tablet/PC inalterados', () => {
  // Central aprovado (tablet/PC) verde intacto.
  assert.ok(/\.btn-pad-play \{[^}]*position: fixed; left: 50%[^}]*width: 64px; height: 64px[^}]*color: #2ee6a8/s.test(html),
    'tablet/PC central verde intacto');
  // Celular principal: compacto na fileira, aparência normal.
  assert.match(html, /\.toolbar-central \.btn-pad-play \{/);
  assert.ok(html.includes('onpointerdown="_padPlayPressInicio(event)"') &&
            html.includes('onclick="_padPlayClique(event)"'),
    'tocar play/pausa e segurar painel preservados');
});
