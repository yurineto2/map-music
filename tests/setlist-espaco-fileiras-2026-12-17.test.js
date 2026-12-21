// Micro ajuste — 2026-12-17: espaçamento das fileiras da setlist.
// Primeira fileira top, segunda com rombo escuro enorme: a grade
// (flex:1, altura definida) esticava as fileiras automáticas para
// preencher a tela. #evento-grid agora ancora no topo com fileiras
// do tamanho do conteúdo, igual em todas.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('setlist ancora fileiras no topo sem esticar', () => {
  const i = html.indexOf('#evento-grid {');
  assert.ok(i > 0, 'regra #evento-grid existe');
  const regra = html.slice(i, html.indexOf('}', i));
  assert.ok(/align-content:\s*start/.test(regra), 'align-content start');
  assert.ok(/grid-auto-rows:\s*max-content/.test(regra),
    'fileira do tamanho do cartão');
});

test('grade base e cartões intactos (micro ajuste só no espaçamento)', () => {
  assert.ok(/\.biblioteca-grid \{[^}]*gap:\s*16px/.test(html),
    'gap de 16px entre fileiras preservado');
  assert.ok(html.includes('id="evento-grid"'), 'grid do evento no HTML');
  assert.ok(html.includes('modal-addmusica-minus'), '+/− do evento intacto');
});
