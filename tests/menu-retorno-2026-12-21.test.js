// 2026-12-21: fechar painel aberto pelo menu lateral volta ao menu
// aberto (×, gesto ou Escape); origem diferente não retorna.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('mm-cabecalhos-padrao-style'),
  html.indexOf('</script>', html.indexOf('mm-cabecalhos-padrao-script')));

test('todos os painéis do menu lateral têm origem rastreada', () => {
  const itens = [
    ['abrirModalPerfil', 'perfil'], ['adminMostrarAba', 'admin'],
    ['abrirBiblioteca', 'biblioteca'], ['abrirModalAmigos', 'amigos'],
    ['abrirChatGlobal', 'chat'], ['abrirCalendario', 'calendario'],
    ['abrirPads', 'pads'], ['abrirBuscarTom', 'buscar-tom'],
    ['abrirModalStats', 'stats'], ['abrirDicionarioAcordes', 'dicionario'],
  ];
  for (const [fn, chave] of itens) {
    assert.ok(html.includes(fn + '('), 'item do menu: ' + fn);
    assert.ok(bloco.includes(fn + ":['" + chave + "'"), 'origem: ' + chave);
  }
  // Limpar Seção é ação, não painel: limpa a origem
  assert.match(bloco, /else limparOrigemMenu\(\)/);
});

test('fechar volta ao menu aberto; abrir outro painel não', () => {
  assert.match(bloco, /function reabrirMenuLateral\(\)/);
  assert.match(bloco, /menu\.classList\.add\('show'\)/);
  assert.match(bloco, /btn\.setAttribute\('aria-expanded','true'\)/);
  assert.match(bloco, /_suprimirRetornoAte/);
  assert.match(bloco, /algumPainelMenuAberto\(\)/);
  assert.match(bloco, /window\._fecharOutrosPaineis=embrulhada/);
  // só retorna depois de ver o painel aberto e depois fechado
  assert.match(bloco, /viuAberto=true/);
  assert.match(bloco, /if\(Date\.now\(\)-inicio>3000\)limparOrigemMenu\(\)/);
});

test('Show, sala e formulários sem retorno indevido', () => {
  for (const fora of ['toggleRepertorioShow', 'abrirModalSala',
      'abrirFormEvento', 'fecharFormEvento'])
    assert.ok(!bloco.includes(fora + ":['"), fora + ' fora do retorno');
  // formulário do calendário fecha sem fechar o calendário
  assert.ok(html.includes('function fecharFormEvento('));
  assert.ok(html.includes("id=\"cal-overlay\""));
});
