// 2026-12-21: Configurações da cifra/show — × sobre o nome e × grande.
// Painéis mais largos, título usa a largura restante e pode quebrar sem
// sobreposição; ×/quadradinho menores em todos os cabeçalhos (visual 34px, toque invisível 44px).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('mm-cabecalhos-padrao-style'),
  html.indexOf('</script>', html.indexOf('mm-cabecalhos-padrao-script')));

test('painéis cifra/show mais largos, × ao lado do título', () => {
  assert.match(html, /#cifra-config-panel \{ width:min\(380px, calc\(100vw - 24px\)\)[^}]*padding:4px 16px 18px/);
  assert.match(html, /#tp-content \{ width: min\(400px, calc\(100vw - 24px\)\); padding: 4px 16px 18px/);
  assert.ok(html.includes("['.cc-title-row','.cc-title','.cc-close'"));
  assert.ok(html.includes("['.tp-title-row','.tp-title','.tp-close'"));
});

test('título longo não fica sob o × nem corta feio', () => {
  assert.match(bloco, /\.mm-std-brand\{display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 auto\}/);
  assert.match(bloco, /\.mm-std-titlewrap\{min-width:0;flex:1 1 auto\}/);
  assert.match(bloco, /\.mm-std-title\{[^}]*white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:normal;word-break:normal/);
  assert.match(bloco, /\.mm-std-header\.mm-std-compact\{gap:9px!important\}/);
  assert.match(bloco, /\.mm-std-header>\.mm-std-close,\.mm-std-header>\.mm-std-action\{flex-shrink:0!important\}/);
  // Geometria celular: logo 38 + gaps 9+9 + toque × 44 = 100; sobra pro
  // título mesmo em 320px (painel 296 - padding 32 = 264; título 164px).
  for (const vw of [320, 360, 390]) {
    const painel = Math.min(380, vw - 24);
    const titulo = painel - 32 - 100;
    assert.ok(titulo >= 160, `vw=${vw} título=${titulo}`);
  }
});

test('× e quadradinho menores em todos, toque confortável', () => {
  assert.match(bloco, /\.mm-std-close\{width:44px!important;height:44px!important;min-height:44px!important;min-width:44px!important;flex:0 0 44px!important;[^}]*background:transparent!important/);
  assert.match(bloco, /\.mm-std-close svg\{width:16px;height:16px;padding:8px;box-sizing:content-box;[^}]*border-radius:10px/); // × 16px atual + padding 16 + bordas 2 = quadradinho justo de 34px
  assert.match(bloco, /body\.theme-light \.mm-std-close\{/);
  assert.match(bloco, /\.mm-std-close svg\{width:16px;height:16px;padding:8px/);
});

test('gesto e retorno ao menu preservados', () => {
  assert.match(bloco, /instalarGesto\(h,fechar,seletor\)/);
  assert.match(bloco, /reabrirMenuLateral\(\)/);
  assert.match(bloco, /@media\(max-width:560px\)/);
  assert.match(bloco, /@media\(min-width:561px\) and \(max-width:900px\)/);
});
