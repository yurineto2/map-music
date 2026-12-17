// Ponto entre notas maior, grosso e cinza — 2026-12-16.
// Autorização do Neto: só o visual do separador. Depois ele pediu notas
// mais juntas e ponto mais transparente, sem mudar o texto salvo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('ponto: espelho cinza maior sem mudar texto nem deslocar cursor', () => {
  // Visual: cinza bem transparente, maior/grosso, largura de 1 caractere.
  assert.match(html, /\.cifra-ponto \{[^}]*width: calc\(1ch \/ 1\.35\)[^}]*color: rgba\(138,143,152,\.42\)[^}]*font-size: 1\.35em[^}]*font-weight: 900/s);
  // Acorde normal por dentro; aproximação é word-spacing negativo
  // igual na cifra e no espelho (cursor/seleção/quebra alinhados).
  assert.match(html, /\.chord-area \{[^}]*letter-spacing: normal; word-spacing: -0\.42em/s);
  assert.match(html, /\.cifra-espelho \{[^}]*letter-spacing: normal; word-spacing: -0\.42em/s);
  assert.doesNotMatch(html, /\.cifra-ponto \{[^}]*color: (#fff|#ffffff|white|var\(--note-color\))/s);
  // Textarea transparente por cima do espelho, cursor visível nos temas.
  assert.match(html, /\.cifra-wrap \.chord-area \{[^}]*color: transparent[^}]*caret-color: var\(--note-color\)/s);
  assert.match(html, /body\.theme-light \.cifra-wrap \.chord-area \{ color: transparent !important; caret-color: #1A1A1E; \}/);
  assert.match(html, /body\.theme-light \.cifra-espelho \{ color: #1A1A1E; \}/);
  // Fonte da cifra e do Show acompanham o espelho (celular/tablet/PC).
  assert.match(html, /'\.chord-area,\.cifra-espelho \{ font-size:/);
  assert.match(html, /body\.performance-mode \.chord-area,body\.performance-mode \.cifra-espelho \{ font-size:/);
  // Espelho não recebe toque nem leitura de tela.
  assert.match(html, /<div class="cifra-espelho" aria-hidden="true"><\/div>/);
  assert.match(html, /\.cifra-espelho \{[^}]*pointer-events: none/s);

  const ctx = { console };
  vm.createContext(ctx);
  const i = html.indexOf('function _cifraEspelhoHtml(texto)');
  vm.runInContext(html.slice(i, html.indexOf('function _cifraAplicarPontinhos', i)), ctx);
  const f = v => vm.runInContext('_cifraEspelhoHtml(' + JSON.stringify(v) + ')', ctx);
  assert.equal(f('C · G · Am'),
    'C <span class="cifra-ponto">•</span> G <span class="cifra-ponto">•</span> Am');
  assert.equal(f('C • G'), 'C <span class="cifra-ponto">•</span> G');
  assert.equal(f('<b>C</b> · G'),
    '&lt;b&gt;C&lt;/b&gt; <span class="cifra-ponto">•</span> G', 'escapa HTML');

  // Sincroniza criação, digitação, TOM e CAPO.
  assert.match(html, /_cifraEspelhoSincronizar\(ta\);\n  ta\.style\.height = ta\.scrollHeight/);
  assert.match(html, /function onChordInput\(ta, evento\) \{[\s\S]*?_cifraEspelhoSincronizar\(ta\);/);
  assert.match(html, /_cifraEspelhoSincronizar\(area\);/);
  // Texto salvo continua " · ": parser/dados intactos.
  assert.match(html, /acorde \+ ' · ' : trecho/);
});
