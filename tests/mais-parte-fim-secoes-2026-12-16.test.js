// +PARTE no fim das seções — 2026-12-16.
// Neto: botão + pequeno, verde discreto/elegante, no centro, no final
// das seções, rolando junto com o conteúdo — NÃO fixo/flutuante e NÃO
// entre Salvar/Modo Show. Topo só TOM/metrônomo/CAPO alinhados.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('botão + fica depois da última seção, rolando com o conteúdo', () => {
  const grid = html.indexOf('id="notes-grid"');
  const wrap = html.indexOf('id="adicionar-parte-wrap"');
  const main = html.indexOf('</main>', grid);
  assert.ok(grid > 0 && wrap > grid && wrap < main, 'depois das seções, dentro do conteúdo');
  assert.doesNotMatch(html, />\+ PARTE<\/button>/);
  // Pequeno, verde discreto, alvo de toque de 48px, sem position fixed.
  assert.match(html, /#adicionar-parte-wrap \{ display:flex; justify-content:center;/);
  assert.match(html, /#btn-adicionar-parte \{ width:48px; height:48px;[^}]*border:1px solid rgba\(10,158,110,\.38\); background:rgba\(10,158,110,\.10\); color:var\(--accent-primary\)/);
  assert.doesNotMatch(html, /#adicionar-parte-wrap \{[^}]*position:\s*(fixed|absolute|sticky)/);
  assert.doesNotMatch(html, /#btn-adicionar-parte \{[^}]*position:\s*(fixed|absolute|sticky)/);
  assert.match(html, /id="btn-adicionar-parte" onclick="adicionarParte\(\)" aria-label="Adicionar parte"/);
});

test('topo alinhado sem +PARTE; visitante e show sem botão morto', () => {
  const toolbar = html.slice(html.indexOf('class="toolbar-central"'),
    html.indexOf('id="cifra-cabecalho"'));
  assert.match(toolbar, />TOM</);
  assert.match(toolbar, /id="metro-fab-btn"/);
  assert.match(toolbar, /id="editor-capo-select-btn"/);
  assert.doesNotMatch(toolbar, /btn-adicionar-parte|\+ PARTE/);
  assert.match(html, /body\.viewer-mode #adicionar-parte-wrap, body\.performance-mode #adicionar-parte-wrap \{ display:none !important; \}/);
  // Adicionar continua rascunho e rola até a seção nova sem cobrir.
  const i = html.indexOf('function adicionarParte()');
  const fn = html.slice(i, html.indexOf('function addPart(', i));
  assert.match(fn, /if \(isViewer \|\| _emModoShow\(\)\) return;/);
  assert.match(fn, /addPart\(\);[\s\S]*?_markDirty\(\);[\s\S]*?broadcastEstado\(\);/);
  assert.match(fn, /scrollIntoView\(\{ block: 'end'/);
});
