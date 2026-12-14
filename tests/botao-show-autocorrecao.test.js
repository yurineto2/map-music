// 2026-12-14: botão Modo Show transparente/embolado com a cifra na sala
// (style inline background:none vencia o CSS) e teclado corrigindo notas.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('botão Modo Show opaco, sem inline transparente', () => {
  const btn = html.match(/<button class="mode-show-container"[\s\S]*?>/)[0];
  assert.ok(!btn.includes('background:none'), 'inline transparente removido');
  assert.ok(!btn.includes('border:none'), 'inline sem borda removido');
  assert.ok(html.includes('background: #082018;'), 'fundo sólido fora do show');
  assert.ok(html.includes('background: #280808;'), 'fundo sólido vermelho no show');
});

test('sem correção automática nos campos de cifra/notas/código', () => {
  const attrs = 'autocorrect="off" autocapitalize="off" spellcheck="false"';
  assert.ok(html.includes('class="part-title-input"') && html.includes(attrs + ' value='));
  assert.ok(html.includes('<textarea class="chord-area" ' + attrs));
  assert.ok(html.includes('<textarea class="cifra-textarea" ' + attrs));
  assert.strictEqual((html.match(/autocorrect="off"/g) || []).length, 5);
});
