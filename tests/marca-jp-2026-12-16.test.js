// Marquinha JP cinza no cantinho — 2026-12-16. Autorização do Neto: só a marca.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('marca JP: SVG cinza discreto, sem toque, abaixo dos botões', () => {
  assert.match(html, /<div class="marca-jp" aria-hidden="true"><svg viewBox="0 0 124 104" fill="currentColor"/);
  // J, P com nota musical (haste, bandeira e cabeça) e onda embaixo.
  assert.match(html, /M14 34h38v40/);
  assert.match(html, /M58 34h34v14H73v50H58Z/);
  assert.match(html, /<ellipse cx="76" cy="66"/);
  assert.match(html, /M6 94C30 108/);
  // Pequena, cinza, cantinho inferior central, sem capturar toque.
  assert.match(html, /\.marca-jp\{[^}]*bottom:calc\(12px \+ env\(safe-area-inset-bottom,0px\)\)[^}]*z-index:800[^}]*width:42px[^}]*color:#9aa0a6[^}]*opacity:\.5[^}]*pointer-events:none/s);
  assert.match(html, /body\.theme-light \.marca-jp\{color:#6b7280;opacity:\.55\}/);
  assert.match(html, /@media \(min-width:768px\)\{\.marca-jp\{width:48px\}\}/);
  // Ícone M/PWA intacto.
  assert.match(html, /rel="manifest"/);
});
