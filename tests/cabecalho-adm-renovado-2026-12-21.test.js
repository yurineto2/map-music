// 2026-12-21: cabeçalho ADM renovado — limpo no padrão (logo M + nome +
// × vermelho vidro neutro), estatísticas fora do cabeçalho em faixa
// própria de 4 colunas, gesto e retorno ao menu preservados.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('mm-cabecalhos-padrao-style'),
  html.indexOf('</script>', html.indexOf('mm-cabecalhos-padrao-script')));
const painel = html.slice(html.indexOf('id="admin-painel"'),
  html.indexOf('id="adm-user-list"'));
const cabecalho = painel.slice(0, painel.indexOf('class="adm-toolbar"'));
const toolbar = painel.slice(painel.indexOf('class="adm-toolbar"'));

test('cabeçalho ADM só logo M, nome e fechar, sem estatísticas', () => {
  assert.match(cabecalho, /class="adm-header"/);
  assert.match(cabecalho, /class="mm-std-mark"[^>]*><img src="\/icons\/icon-192\.png"/);
  assert.match(cabecalho, /class="adm-header-title">Administração</);
  assert.match(cabecalho, /class="mm-std-kicker">MAP MUSIC PRO · CONTROLE DE USUÁRIOS</);
  assert.match(cabecalho, /class="adm-header-close" onclick="adminMostrarAba\('app'\)" aria-label="Fechar"/);
  assert.ok(!cabecalho.includes('adm-stat-'), 'estatística vazou pro cabeçalho');
  assert.ok(!cabecalho.includes('adm-search'), 'busca vazou pro cabeçalho');
});

test('estatísticas em faixa própria de 4 colunas, busca preservada', () => {
  for (const id of ['adm-stat-total','adm-stat-ativos','adm-stat-pendentes','adm-stat-restritos'])
    assert.ok(toolbar.includes('id="' + id + '"'), 'sumiu ' + id);
  assert.match(bloco, /\.adm-stats\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  for (const id of ['adm-search','adm-filtro-btn','adm-ordenar-btn','adm-reload-btn'])
    assert.ok(toolbar.includes('id="' + id + '"'), 'sumiu ' + id);
  assert.match(toolbar, /onclick="admCarregar\(\)"/);
});

test('padrão, gesto e retorno ao menu ligados ao novo cabeçalho', () => {
  assert.ok(bloco.includes("['#admin-painel > .adm-header','.adm-header-title','.adm-header-close',null,'']"));
  assert.match(bloco, /\.mm-std-close\{[^}]*color:#ff5b6a!important/);
  assert.match(bloco, /instalarGesto\(h,fechar,seletor\)/);
  assert.match(bloco, /adminMostrarAba:\['admin','admin-painel','display'\]/);
});

test('claro/escuro e celular/tablet/PC sem apertar', () => {
  assert.match(bloco, /body\.theme-light \.adm-toolbar\{/);
  assert.match(bloco, /body\.theme-light \.adm-stat\{/);
  assert.match(bloco, /@media\(max-width:560px\)\{[\s\S]*?\.adm-toolbar\{padding:11px 12px 10px\}/);
  assert.match(bloco, /@media\(min-width:561px\) and \(max-width:900px\)\{[\s\S]*?\.adm-toolbar\{padding-left:22px/);
  assert.match(bloco, /#admin-painel \.adm-header-inner\{width:100%;max-width:1120px/);
});
