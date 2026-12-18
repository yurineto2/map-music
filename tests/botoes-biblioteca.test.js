// Auditoria 2026-12-15: excluir evento não respondia — a confirmação
// nascia com z-index 100020, atrás da biblioteca (300500), invisível.
// Botões do álbum eram pequenos/invisíveis no hover e itens do menu
// eram divs (sem teclado no PC); drag do evento roubava toque no botão.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('confirmação de excluir nasce acima da biblioteca e dos menus', () => {
  assert.match(html, /\.biblioteca-overlay \{[^}]*z-index: 300500;/);
  assert.match(html, /function _overlayBg\(\) \{[^}]*z-index:400100;/);
  assert.match(html, /function _overlayBgBottom\(\) \{[^}]*z-index:400100;/);
  // excluir álbum e evento usam esse overlay
  assert.match(html, /function deleteSongBiblioteca[\s\S]*?overlay\.style\.cssText = _overlayBg\(\);/);
  assert.match(html, /function deletarEvento[\s\S]*?overlay\.style\.cssText = _overlayBg\(\);/);
});

test('botões do álbum/evento: alvo grande e sempre visível', () => {
  assert.match(html, /\.album-menu-btn \{[^}]*width: 40px; height: 40px;[^}]*opacity: 0\.92;/);
  assert.match(html, /\.album-show-btn \{[^}]*width: 40px; height: 40px;/);
  assert.match(html, /\.ev-more-btn \{[^}]*width: 40px; height: 40px;/);
  assert.doesNotMatch(html, /\.album-menu-btn \{[^}]*opacity: 0;/);
});

test('itens do menu do álbum são botões de verdade (toque, mouse e teclado)', () => {
  assert.strictEqual((html.match(/<button type="button" class="ctx-item/g) || []).length, 9);
  assert.match(html, /<button type="button" class="ctx-item ctx-danger" id="ctx-deletar" onclick="ctxAcao\('deletar'\)">/);
  assert.match(html, /\.ctx-item \{[^}]*min-height: 44px;/);
});

test('arrastar música no evento não rouba o toque nos botões do card', () => {
  assert.match(html, /function onDragStart\(e\) \{\s+if \(e\.target\.closest && e\.target\.closest\('button'\)\) \{ e\.preventDefault\(\); return; \}/);
  assert.match(html, /function onTouchStart\(e\) \{[\s\S]*?if \(e\.target\.closest && e\.target\.closest\('button'\)\) return;/);
});
