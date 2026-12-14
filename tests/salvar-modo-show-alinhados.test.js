// 2026-12-14: no celular, Salvar música ficava em cima da última seção e
// desalinhado do Modo Show. Mesma linha, mesma altura, respiro no fim.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('Salvar e Modo Show usam a mesma altura e distância do fundo', () => {
  assert.ok(html.includes('--acoes-altura: 48px'));
  assert.ok(html.includes('--acoes-bottom: calc(24px + env(safe-area-inset-bottom, 0px))'));
  const salvar = html.match(/\.btn-save-vitro \{[\s\S]*?\}/)[0];
  assert.ok(salvar.includes('bottom: var(--acoes-bottom)'));
  assert.ok(salvar.includes('min-height: var(--acoes-altura)'));
  const show = html.match(/\.mode-show-container \{\n  position: fixed !important;[\s\S]*?\}/)[0];
  assert.ok(show.includes('bottom: var(--acoes-bottom) !important'));
  assert.ok(show.includes('min-height: var(--acoes-altura)'));
  assert.ok(!html.includes('.mode-show-container { bottom: 30px !important'));
});

test('celular: mesma margem lateral e respiro para a última seção', () => {
  assert.ok(html.includes('--acoes-bottom: calc(16px + env(safe-area-inset-bottom, 0px)); --acoes-margem: 12px'));
  assert.ok(html.includes('padding: 10px 10px calc(var(--acoes-bottom) + var(--acoes-altura) + 28px)'));
  assert.ok(html.includes('left: max(var(--acoes-margem), env(safe-area-inset-left, 0px))'));
  assert.ok(html.includes('right: max(var(--acoes-margem), env(safe-area-inset-right, 0px)) !important'));
});

test('banner de instalação sobe os dois juntos, alinhados', () => {
  assert.ok(html.includes('body.pwa-banner-aberto .btn-save-vitro { bottom: calc(116px + env(safe-area-inset-bottom, 0px)); }'));
  assert.ok(html.includes('body.pwa-banner-aberto .mode-show-container { bottom: calc(116px + env(safe-area-inset-bottom, 0px)) !important; }'));
});
