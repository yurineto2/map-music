// 2026-12-21: cabeçalhos usam a logo oficial M do app
// (/icons/icon-192.png, gerada no predeploy), não letra M genérica.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('mm-cabecalhos-padrao-style'),
  html.indexOf('</script>', html.indexOf('mm-cabecalhos-padrao-script')));

test('dicionário já nasce com a logo oficial, sem M de texto', () => {
  assert.match(html, /<div class="chdict-mark" aria-hidden="true"><img src="\/icons\/icon-192\.png" alt="" width="38" height="38"/);
  assert.ok(!html.includes('<div class="chdict-mark">M</div>'));
  assert.ok(!bloco.includes("m.textContent='M'"), 'decorador não cria M genérico');
});

test('decorador converte marca existente e cria as demais com a logo', () => {
  assert.match(bloco, /var LOGO_M='<img src="\/icons\/icon-192\.png"/);
  assert.match(bloco, /function padronizarMarca\(m\)/);
  assert.match(bloco, /m\.dataset\.mmLogoM='1'/);
  assert.match(bloco, /m\.innerHTML=LOGO_M/);
  assert.match(bloco, /var marcaExistente=h\.querySelector\('\.mm-std-mark,\.chdict-mark'\);\s*if\(marcaExistente\)padronizarMarca\(marcaExistente\);\s*else\{/);
  assert.match(bloco, /querySelectorAll\('\.mm-std-mark,\.chdict-mark'\)\.forEach\(padronizarMarca\)/);
  assert.ok(!/onclick\s*=/.test(bloco), 'ações intactas');
});

test('30 cabeçalhos, 38px nítido, claro/escuro e celular/tablet/PC', () => {
  const conf = (bloco.match(/^\s+\['/gm) || []).length;
  assert.ok(conf >= 30, 'CONF+TITULOS=' + conf);
  assert.match(bloco, /\.mm-std-mark,\.chdict-mark\{width:38px;height:38px;flex:0 0 38px/);
  assert.match(bloco, /overflow:hidden;background:#06060c/);
  assert.match(bloco, /body\.theme-light \.mm-std-mark,body\.theme-light \.chdict-mark\{/);
  assert.match(bloco, /@media\(max-width:560px\)/);
  assert.match(bloco, /@media\(min-width:561px\) and \(max-width:900px\)/);
  assert.match(bloco, /\.evento-detalhe-header \.mm-std-mark\{display:none\}/);
});
