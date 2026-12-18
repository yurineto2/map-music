// Toolbar tablet/PC — 2026-12-18: mesma sequência do celular,
// troca de tom, capo e metrônomo. A ordem mora no DOM, então vale
// em qualquer breakpoint/orientação (tablet retrato/deitado e PC);
// o celular mantém tom/capo/metrônomo/pad e o play central do
// tablet/PC e o canto esquerdo vermelho do Show ficam intactos.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function toolbar() {
  const ini = html.indexOf('<div class="toolbar-central">');
  assert.ok(ini > 0, 'toolbar existe');
  const fim = html.indexOf('<div id="cifra-cabecalho">', ini);
  assert.ok(fim > ini, 'toolbar fechada');
  return html.slice(ini, fim);
}

test('ordem no DOM: troca de tom, capo, metrônomo (tablet e PC)', () => {
  const t = toolbar();
  const tom = t.indexOf('class="tool-group"');
  const capo = t.indexOf('id="editor-capo-select-btn"');
  const metro = t.indexOf('id="metro-fab-btn"');
  const badge = t.indexOf('id="tom-original-badge"');
  assert.ok(tom > -1 && capo > tom, '1º troca de tom, 2º capo');
  assert.ok(metro > capo, '3º metrônomo, depois do capo');
  assert.ok(badge > metro, 'badge de tom original continua depois');
  assert.ok(t.indexOf('id="editor-capo-select"') < capo,
    'input oculto do capo acompanha o botão');
});

test('celular preservado: tom, capo, metrônomo, pad por último', () => {
  const ini = html.indexOf('Celular: o play sai do meio');
  const b = html.slice(ini, html.indexOf('/* Seletor do tom do pad', ini));
  assert.ok(/\.toolbar-central \.tool-group \{ order: 1; \}/.test(b), '1º tom');
  assert.ok(/\.toolbar-central #editor-capo-select-btn \{ order: 2; \}/.test(b), '2º capo');
  assert.ok(/\.toolbar-central #metro-fab-btn \{ order: 3; \}/.test(b), '3º metrônomo');
  assert.ok(/\.toolbar-central \.btn-pad-play \{\s+order: 4;/.test(b), '4º pad');
});

test('vizinhos preservados: play central tablet/PC, Show canto esquerdo', () => {
  assert.ok(/\.btn-pad-play \{[^}]*position: fixed; left: 50%[^}]*width: 64px; height: 64px/.test(html),
    'tablet/PC: central aprovado intacto');
  assert.ok(/body\.performance-mode \.btn-pad-play \{[^}]*left: max\(16px/.test(html),
    'Show: canto inferior esquerdo intacto');
  assert.ok(/body\.performance-mode \.toolbar-central \{ display: none !important; \}/.test(html),
    'Show: toolbar continua escondida');
});
