// 2026-12-14: Salvar música/alteração escondido atrás do banner de
// instalação e pequeno/apagado. Um botão só, grande, opaco, acessível.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('um único botão salvar, grande e opaco', () => {
  assert.strictEqual((html.match(/id="btn-save-vitro"/g) || []).length, 1);
  const css = html.match(/\.btn-save-vitro \{[\s\S]*?\}/)[0];
  assert.ok(css.includes('min-height: var(--acoes-altura)'));
  assert.ok(html.includes('--acoes-altura: 48px'));
  assert.ok(css.includes('background: #101018'));
  assert.ok(css.includes('z-index: 2100'));
  assert.ok(css.includes('bottom: var(--acoes-bottom)'));
  assert.ok(html.includes('--acoes-bottom: calc(24px + env(safe-area-inset-bottom, 0px))'));
});

test('banner de instalação não esconde Salvar/Modo Show', () => {
  assert.ok(html.includes('body.pwa-banner-aberto .btn-save-vitro'));
  assert.ok(html.includes('body.pwa-banner-aberto .mode-show-container'));
  assert.ok(html.includes("classList.add('pwa-banner-aberto')"));
  assert.ok(html.includes("classList.remove('pwa-banner-aberto')"));
});

test('salvar confirma: alteração e música nova com toast', () => {
  assert.ok(html.includes("showToast(_evSalvar ? 'Alteração salva só neste evento.' : _i18n('changesSaved'))"));
  assert.ok(html.includes("showToast(_i18n('songSaved'), 'success')"));
});
