// Marquinha JP cinza — 2026-12-16. Neto rejeitou a JP fixa no centro
// entre Salvar/Modo Show e o desenho pouco nítido: agora ela fica no
// final da página, canto inferior esquerdo, rolando com o conteúdo,
// com o desenho vetorizado da referência escolhida (JP + nota + onda).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('marca JP: final da página, canto inferior esquerdo, nunca fixa', () => {
  // Uma única marca, dentro do conteúdo principal, depois do + final.
  assert.strictEqual((html.match(/class="marca-jp"/g) || []).length, 1);
  const iMais = html.indexOf('id="btn-adicionar-parte"');
  const iMarca = html.indexOf('class="marca-jp"');
  const iFimMain = html.indexOf('</main>');
  assert.ok(iMais > -1 && iMarca > iMais && iMarca < iFimMain,
    'marca depois do + final e dentro do main');
  // CSS no fluxo: sem position:fixed, alinhada à esquerda, sem toque.
  const css = html.match(/\.marca-jp\{([^}]*)\}/)[1];
  assert.doesNotMatch(css, /position:fixed/);
  assert.doesNotMatch(css, /left:50%/);
  assert.match(css, /width:64px/);
  assert.match(css, /margin:30px auto 0 2px/);
  assert.match(css, /color:#aeb4bc/);
  assert.match(css, /pointer-events:none/);
  assert.match(html, /body\.theme-light \.marca-jp\{color:#6b7280;opacity:\.68\}/);
  assert.match(html, /@media \(min-width:768px\)\{\.marca-jp\{width:76px\}\}/);
});

test('marca JP: desenho fiel à referência (JP, nota no P e onda)', () => {
  assert.match(html, /<div class="marca-jp" aria-hidden="true"><svg viewBox="0 0 260 250" fill="currentColor" fill-rule="evenodd"/);
  // Quatro formas da referência: P+nota, J, curva interna da nota e onda.
  const d = html.match(/class="marca-jp"[^>]*><svg[^>]*><path d="([^"]+)"/)[1];
  assert.strictEqual((d.match(/M/g) || []).length, 4);
  assert.ok(d.length > 1500, 'vetor detalhado, não simplificado');
  // Ícone M/PWA intacto.
  assert.match(html, /rel="manifest"/);
});
