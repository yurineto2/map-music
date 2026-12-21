// 2026-12-21: Calendário organizado — cabeçalho padrão só logo M +
// Calendário + × vermelho vidro neutro; Novo dentro do conteúdo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const cal = html.slice(html.indexOf('<div id="cal-overlay"'),
  html.indexOf('<!-- Formulário de novo/editar evento -->'));

test('cabeçalho só título e ×, sem voltar e sem Novo', () => {
  const cab = cal.slice(cal.indexOf('cal-header'), cal.indexOf('cal-conteudo'));
  assert.ok(cab.includes('id="cal-title"'));
  assert.ok(cab.includes('class="cal-close"'));
  assert.ok(cab.includes('onclick="fecharCalendario()"'));
  assert.ok(!cab.includes('calNavMes'), 'sem navegação no cabeçalho');
  assert.ok(!cab.includes('abrirFormEvento'), 'Novo fora do cabeçalho');
  assert.ok(!cab.includes('polyline points="15 18'), 'sem chevron de voltar');
  assert.ok(!cal.includes('id="cal-mes-label"'), 'mês não duplica no cabeçalho');
  // decorador padroniza com logo M e × vidro neutro
  assert.ok(html.includes("['#cal-overlay > div:first-child','#cal-title','.cal-close',null,'']"));
});

test('Novo dentro do conteúdo, abaixo da grade, antes dos próximos', () => {
  const iGrade = cal.indexOf('id="cal-grid"');
  const iNovo = cal.indexOf('cal-novo-btn');
  const iProx = cal.indexOf('cal-upcoming-label');
  assert.ok(iGrade > 0 && iNovo > iGrade && iProx > iNovo);
  assert.ok(cal.includes('onclick="abrirFormEvento()"'));
  assert.ok(cal.includes('id="cal-new-label"'));
  assert.match(html, /\.cal-novo-btn\{[^}]*min-height:52px/);
});

test('conteúdo organizado e rolável, claro/escuro, celular/tablet/PC', () => {
  assert.match(html, /\.cal-conteudo\{flex:1;overflow-y:auto/);
  assert.match(html, /\.cal-miolo\{max-width:640px;margin:0 auto/);
  assert.match(html, /\.cal-grade-cartao\{/);
  assert.match(html, /body\.theme-light #cal-overlay\{background:#f4f4f2\}/);
  assert.match(html, /body\.theme-light \.cal-evento-nome\{color:#1a1a1e\}/);
  assert.match(html, /@media\(min-width:561px\)\{\.cal-conteudo\{padding:24px 22px/);
});

test('criar/editar/excluir, datas e gesto preservados', () => {
  for (const fn of ['abrirCalendario', 'fecharCalendario', 'calNavMes',
      'abrirFormEvento', 'fecharFormEvento', 'calSalvarEvento', 'calDeletarEvento'])
    assert.ok(html.includes('function ' + fn + '('), fn);
  assert.ok(html.includes("abrirFormEvento(null, dataStr)"), 'tocar no dia cria');
  assert.ok(html.includes("abrirFormEvento(\\'"), 'tocar no evento edita');
  assert.match(html, /class="cal-evento"/);
  assert.match(html, /_calTipoIcon\(ev\.tipo\)/);
  // gesto puxar fecha pelo × existente
  assert.match(html, /instalarGesto\(h,fechar,seletor\)/);
});
