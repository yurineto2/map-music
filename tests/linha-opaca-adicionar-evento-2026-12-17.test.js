// Micro ajuste — 2026-12-17: linha guia opaca na lista de
// adicionar ao evento. Entre o nome da música e o artista, uma
// linha bem opaca chega até o +/− para a pessoa saber em qual
// música o botão vai agir. Só CSS: não captura toque, não cobre
// o texto e não mexe em +/−, escurecido, busca, ordem ou cantor.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function regra(seletor) {
  const i = html.indexOf('\n' + seletor + ' {');
  assert.ok(i > 0, 'regra ' + seletor + ' existe');
  return html.slice(i, html.indexOf('}', i));
}

test('linha guia opaca do texto até o +/−, sem capturar toque', () => {
  const r = regra('.modal-addmusica-item::after');
  assert.ok(/content:\s*''/.test(r), 'pseudo-elemento desenhado');
  assert.ok(/flex:\s*1/.test(r), 'estica do texto até o botão');
  assert.ok(/border-top:\s*1px solid rgba\(255,255,255,0\.14\)/.test(r),
    'linha fina bem opaca no tema escuro');
  assert.ok(/pointer-events:\s*none/.test(r), 'não captura o toque');
  assert.ok(/order:\s*1/.test(r), 'fica entre o texto e o botão');
  assert.ok(/order:\s*2/.test(regra('.modal-addmusica-item > button')),
    'botão depois da linha');
});

test('tema claro tem a linha opaca equivalente', () => {
  const r = regra('body.theme-light .modal-addmusica-item::after');
  assert.ok(/border-top-color:\s*rgba\(0,0,0,0\.16\)/.test(r),
    'linha opaca escura sobre fundo claro');
});

test('vizinhos intactos: +/−, escurecido, busca, ordem e cantor', () => {
  assert.ok(html.includes('modal-addmusica-minus'), '− de remover intacto');
  assert.ok(/\.modal-addmusica-item\.added > div \{ opacity: 0\.35; \}/.test(html),
    'música adicionada continua escura');
  assert.ok(html.includes('_addMusicaOrdenadas'), 'ordem alfabética intacta');
  assert.ok(html.includes('modal-addmusica-search'), 'busca intacta');
  assert.ok(html.includes("escapeHtml(String(s.artista))"), 'artista/cantor intacto');
  assert.ok(html.includes('removerDoEventoLista'), 'remover pela lista intacto');
});
