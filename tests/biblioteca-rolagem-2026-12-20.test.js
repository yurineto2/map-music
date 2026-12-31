// 2026-12-20: Biblioteca rola inteira; só cabeçalho (nome+fechar) e
// abas Músicas/Eventos fixos. Busca/ordenar/tags/lista rolam juntos e
// reaparecem no topo; último item não corta (celular/tablet/PC).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function regra(sel) {
  const todos = [...html.matchAll(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([^}]*)\\}', 'g'))];
  assert.ok(todos.length, sel);
  return todos.map(m => m[1]).join('\n');
}
test('só cabeçalho e abas fixos; página rola inteira', () => {
  assert.match(regra('.biblioteca-header'), /flex-shrink: 0/);
  assert.match(regra('.biblioteca-tabs'), /position: sticky; top: 0/);
  assert.match(regra('.biblioteca-main'), /overflow-y: auto/);
  assert.match(regra('.biblioteca-main'), /min-height: 0/);
  assert.match(regra('.biblioteca-grid'), /overflow: visible; flex: 0 0 auto/);
  assert.match(regra('.biblioteca-grid'), /padding: 16px 20px 100px/);
  // busca/ordenar/tags não são fixas nem sticky
  for (const sel of ['.biblioteca-search', '.bib-sort-bar', '.bib-tags-bar']) {
    assert.doesNotMatch(regra(sel), /position: (sticky|fixed)/, sel);
  }
  // ordem no DOM: abas, busca, ordenar, tags, lista — tudo no mesmo fluxo
  const ordem = ['biblioteca-tabs', 'biblioteca-search', 'bib-sort-bar',
    'bib-tags-bar', 'biblioteca-grid'].map(x => html.indexOf(x, html.indexOf('id="biblioteca-main"')));
  assert.ok(ordem.every((v, i) => v > 0 && (i === 0 || v > ordem[i - 1])));
});
test('evento: cabeçalho do evento fixo, busca/lista rolam, topo ao abrir', () => {
  assert.match(regra('.evento-detalhe'), /overflow-y: auto/);
  assert.match(regra('.evento-detalhe-header'), /position: sticky; top: 0/);
  assert.match(html, /_bibMainTopo\.scrollTop = 0/);
  assert.match(html, /_bibMainAba\.scrollTop = 0/);
  assert.match(html, /_ed\.scrollTop = 0/);
  assert.ok(html.includes('id="biblioteca-close" onclick="fecharBiblioteca()"'));
});
