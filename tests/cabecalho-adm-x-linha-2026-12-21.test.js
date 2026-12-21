// 2026-12-21: foto do ADM — × caído abaixo do título (cabeçalho alto)
// e botão Voltar duplicado no rodapé. Causa: CSS antigo do ADM por
// posição punha a linha do cabeçalho em coluna em tela <=390px.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('mm-cabecalhos-padrao-style'),
  html.indexOf('</script>', html.indexOf('mm-cabecalhos-padrao-script')));
const painel = html.slice(html.indexOf('id="admin-painel"'),
  html.indexOf('<!-- MODAL AÇÃO ADMIN -->'));

test('cabeçalho ADM em uma linha: logo+nome esquerda, × direita', () => {
  assert.match(bloco, /#admin-painel \.adm-header-inner\{[^}]*display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important/);
  assert.match(bloco, /#admin-painel \.adm-header-inner>\.adm-header-close\{flex:0 0 44px!important;margin-left:auto!important/);
  assert.match(bloco, /#admin-painel \.adm-header-inner>\.mm-std-brand\{display:flex!important;flex-direction:row!important;grid-template-columns:none!important/);
  // título no tamanho padrão, sem a fonte inflada do CSS antigo
  assert.match(bloco, /#admin-painel \.adm-header-title\{font-size:15px!important/);
  // estrutura: marca antes do fechar, dentro da mesma linha
  const cab = painel.slice(0, painel.indexOf('class="adm-toolbar"'));
  assert.ok(cab.indexOf('mm-std-brand') < cab.indexOf('adm-header-close'));
});

test('sem Voltar duplicado no rodapé; três abas equilibradas', () => {
  assert.ok(!painel.includes('adm-tab-voltar'), 'Voltar do rodapé voltou');
  assert.ok(!html.includes("'usuarios','msg','manutencao','voltar'"));
  for (const id of ['adm-tab-usuarios', 'adm-tab-msg', 'adm-tab-manutencao']) {
    const i = painel.indexOf('id="' + id + '"');
    assert.ok(i >= 0, 'sumiu ' + id);
    assert.match(painel.slice(i, i + 400), /style="flex:1;/, id + ' sem flex:1');
  }
  // fechar continua no × do cabeçalho, gesto e menu preservados
  assert.match(painel, /class="adm-header-close" onclick="adminMostrarAba\('app'\)"/);
  assert.ok(bloco.includes("['#admin-painel > .adm-header','.adm-header-title','.adm-header-close',null,'']"));
  assert.match(bloco, /adminMostrarAba:\['admin','admin-painel','display'\]/);
});

test('varredura: nenhum outro cabeçalho em coluna nem Voltar duplicado', () => {
  const colunas = html.match(/flex-direction:column ?!important/g) || [];
  assert.strictEqual(colunas.length, 1, 'só a regra antiga do ADM, neutralizada');
  assert.ok(!html.includes('id="adm-tab-voltar"'));
  // o Voltar da sala é passo do fluxo, não duplicado de fechar
  assert.match(html, /onclick="voltarEscolhaSala\(\)">Voltar</);
});
