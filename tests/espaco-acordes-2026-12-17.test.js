// Espaçamento entre acordes — 2026-12-17.
// Neto corrigiu: NÃO espremer as letras dentro do acorde (F#m normal);
// diminuir o espaço ENTRE um acorde e outro, ao redor do ponto.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('acorde normal por dentro, menos espaço entre acordes', () => {
  // Sem letter-spacing negativo espremendo F#m e afins.
  assert.doesNotMatch(html, /\.chord-area \{[^}]*letter-spacing: -/s);
  assert.doesNotMatch(html, /\.cifra-espelho \{[^}]*letter-spacing: -/s);
  // Aproximação só nos espaços ao redor do ponto, igual nos dois
  // (principal, Show e edição usam o mesmo par cifra/espelho).
  assert.match(html, /\.chord-area \{[^}]*letter-spacing: normal; word-spacing: -0\.42em/s);
  assert.match(html, /\.cifra-espelho \{[^}]*letter-spacing: normal; word-spacing: -0\.42em/s);
  // Ponto cinza transparente, largura do caractere do textarea.
  assert.match(html, /\.cifra-ponto \{[^}]*width: calc\(1ch \/ 1\.35\)[^}]*color: rgba\(138,143,152,\.42\)/s);
  // Texto salvo/parser intactos: separador continua " · ".
  assert.match(html, /acorde \+ ' · ' : trecho/);
  assert.match(html, /placeholder="C • G • Am • F"/);
});
