// Reorganização 2026-12-21: dentro do evento só + · Show ·
// Compartilhar (seta desenhada), sem ⋮ interno, sem Iniciar Show
// duplicado e sem Exportar PDF. Editar evento fica no ⋮ do álbum.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function detalhe() {
  const i = html.indexOf('<div class="evento-detalhe-header">');
  const j = html.indexOf('<div class="biblioteca-search">', i);
  assert.ok(i > 0 && j > i, 'cabeçalho do detalhe do evento');
  return html.slice(i, j);
}

test('dentro do evento: exatamente +, Show e Compartilhar, nesta ordem', () => {
  const h = detalhe();
  const botoes = [...h.matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map(m => m[1]);
  assert.deepStrictEqual(botoes, [
    'btn-add-musica-evento', 'btn-iniciar-show-evento', 'btn-compartilhar-evento',
  ]);
  assert.match(h, /id="btn-add-musica-evento" onclick="abrirAddMusica\(\)"/);
  assert.match(h, /id="btn-iniciar-show-evento" onclick="ativarShowEvento\(eventoAbertoId, null\)"/);
  assert.match(h, /id="btn-compartilhar-evento" onclick="compartilharSetlist\(\)"/);
  // Compartilhar é seta desenhada (SVG), sem texto e sem emoji.
  const compartilhar = h.slice(h.indexOf('btn-compartilhar-evento'));
  assert.match(compartilhar, /<svg[^>]*>[\s\S]*?<path d="M12 15V4"\/>/);
  assert.match(compartilhar, /aria-label="Compartilhar setlist"/);
  assert.doesNotMatch(compartilhar, />\s*Compartilhar\s*</);
});

test('sem ⋮ interno, sem Iniciar Show duplicado e sem Exportar PDF', () => {
  assert.doesNotMatch(html, /ev-more|_evMore|evento-more-/);
  assert.doesNotMatch(html, /exportarSetlistPDF|Exportar PDF|exportPdf/);
  assert.doesNotMatch(html, /abrirEditarEventoAtual/);
  assert.strictEqual((html.match(/ativarShowEvento\(eventoAbertoId, null\)/g) || []).length, 1,
    'Show aparece uma vez só dentro do evento');
});

test('Editar evento fica no ⋮ do álbum na lista de eventos', () => {
  const i = html.indexOf('function abrirMenuEvento(evId, e)');
  const menu = html.slice(i, html.indexOf('function _fecharMenuEvento()', i));
  assert.match(menu, /_evMenuEditar\(/);
  assert.match(menu, /_i18n\('editEvent'\)/);
  assert.match(html, /function _evMenuEditar\(id\) \{ _fecharMenuEvento\(\); abrirEditarEvento\(id,/);
  assert.match(html, /class="evento-menu-btn" onclick="abrirMenuEvento\(\$\{ev\.id\}, event\)"/);
});

test('ações do evento: alvo de toque, tema claro e celular/tablet/PC', () => {
  assert.match(html, /\.evento-detalhe-acoes \{ display: flex;[^}]*gap: 6px;/);
  assert.match(html, /\.evento-acao-btn \{[^}]*width: 40px; height: 40px;[^}]*touch-action: manipulation;/s);
  assert.match(html, /body\.theme-light \.evento-acao-btn \{/);
  assert.match(html, /@media \(max-width: 560px\) \{\s+\.evento-detalhe-header \{ gap: 7px; \}/);
  // Cabeçalho padrão + gesto + retorno ao menu seguem ligados ao detalhe.
  assert.match(html, /\['\.evento-detalhe-header','\.evento-detalhe-title',null,'EVENTO · SETLIST',''\]/);
  assert.match(html, /'\.evento-detalhe-header':function\(h\)\{var b=h\.querySelector\('\.evento-detalhe-back'\);if\(b\)b\.click\(\);\}/);
  assert.match(html, /abrirBiblioteca:\['biblioteca','biblioteca-overlay','show'\]/);
  // Ícone de compartilhar não é apagado pela tradução da interface.
  assert.doesNotMatch(html, /'btn-compartilhar-evento':'shareSetlist'/);
  assert.match(html, /\['btn-compartilhar-evento','shareSetlist'\]/);
});
