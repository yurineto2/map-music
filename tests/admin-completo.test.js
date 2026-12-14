'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const regras = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.txt'), 'utf8');
const draft = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.draft'), 'utf8');

test('admin: código morto removido, nenhum botão falso de excluir', () => {
  for (const morto of [
    'admCriarLinkSeguro', 'admSelVal2', 'admGerarCodigoAleatorio2', 'admGerarLinkInline',
    'admCopiarLink2', 'admNovoLink2', 'admLibBuscarInline', 'admLibRemoverInline',
    'admAbrirLiberarEmail', 'admBuscarPorEmail', 'admConfirmarLiberar', 'admReativarEmail',
    'admRemoverConta', 'admListarTodos', 'admTabSel', 'admin-tabs',
    'adm-btn-renovar', 'adm-btn-desbloquear', 'adm-btn-remover', 'adm-btn-reativar-email',
    '_verificarLinkSeguro', '_lseg_token'
  ]) {
    assert.doesNotMatch(html, new RegExp(morto), morto);
  }
  assert.match(html, /Excluir conta completa não é botão do aplicativo/);
  assert.match(html, /Nenhum botão aqui finge excluir/);
});

test('admin: transições de status seguras, banido e pendente bloqueado têm saída', () => {
  const start = html.indexOf('async admSetStatus(uid, status)');
  const end = html.indexOf('async admRevogarChave(uid)', start);
  const method = html.slice(start, end);
  assert.match(method, /\['ativo', 'pendente', 'bloqueado', 'banido'\]/);
  // Bloquear só quem tinha acesso; pendente não fica preso.
  assert.match(method, /status === 'bloqueado' && atual === 'ativo'/);
  // Banir de pendente/ativo/bloqueado; desbanir/desbloquear restaura.
  assert.match(method, /status === 'banido' && \['pendente', 'ativo', 'bloqueado'\]/);
  assert.match(method, /status === 'ativo' && \(atual === 'bloqueado' \|\| atual === 'banido'\) && resgatou/);
  assert.match(method, /status === 'pendente' && \(atual === 'bloqueado' \|\| atual === 'banido'\) && !resgatou/);
  // Nunca ativa pendente na mão nem mexe na própria conta.
  assert.doesNotMatch(method, /atual === 'pendente' && status === 'ativo'|status === 'ativo' && atual === 'pendente'/);
  assert.match(method, /uid === _authSession\.uid/);
  // UI: banir com confirmação forte, desbanir no mesmo botão.
  assert.match(html, /id="adm-btn-banir" data-adm-action="alternar-banimento"/);
  assert.match(html, /forte: 'BANIR'/);
  assert.match(html, /inputForte\.value\.trim\(\)\.toUpperCase\(\) === c\.forte/);
});

test('admin: gerar e revogar chave, detalhe com foto/ID/copiar/estado da chave', () => {
  assert.match(html, /async admRevogarChave\(uid\)/);
  assert.match(html, /delete: baseName \+ '\/chaves_ativacao\/' \+ perfil\.chaveAtivacaoId/);
  assert.match(html, /chaveAtivacaoId: null, chaveRevogadaEm: agora/);
  assert.match(html, /id="adm-btn-revogar-chave" data-adm-action="revogar-chave"/);
  assert.match(html, /id="adm-acao-detalhe"/);
  assert.match(html, /function _admChaveEstado\(u\)/);
  assert.match(html, /function _admFotoSegura\(u\)/);
  assert.match(html, /async function admCopiarId\(\)/);
  assert.match(html, /'Copiar ID'/);
  // Cartão sem nome repetido e sem e-mail.
  const render = html.slice(html.indexOf('function admRenderizar'), html.indexOf('function admAbrirAcao'));
  assert.doesNotMatch(render, /u\.email/);
  assert.match(render, /Instrumento: ' \+ u\.instrumento/);
  assert.match(render, /'ID ' \+ idFmt/);
});

test('admin: busca Nome/ID/instrumento sem e-mail, ordenação e paginação', () => {
  const busca = html.slice(html.indexOf('function admBuscar()'), html.indexOf('function admAtualizarStats()'));
  assert.doesNotMatch(busca, /u\.email/);
  assert.match(busca, /_admNome\(u\), \(u\.instrumento \|\| ''\), _admIdFormatado\(u\)/);
  assert.match(html, /id="adm-ordenar"/);
  assert.match(html, /Pendentes primeiro/);
  assert.match(html, /async admListarUsuariosPagina\(limite, pageToken\)/);
  assert.match(html, /nextPageToken/);
  assert.match(html, /async function admCarregarMais\(\)/);
  assert.match(html, /'Carregar mais usuários'/);
  // Estatísticas pelo status efetivo, total com + quando há mais páginas.
  assert.match(html, /_admStatusEfetivo\(u\) === 'pendente'/);
  assert.match(html, /_admNextPageToken \? total \+ '\+' : total/);
});

test('admin: comunicado com público, anti-duplo e resultado real sem perder texto', () => {
  assert.match(html, /id="adm-msg-publico"/);
  assert.match(html, /value="pendentes">Usuários pendentes/);
  assert.match(html, /value="todos">Todos, exceto banidos/);
  const fn = html.slice(html.indexOf('async function admEnviarMsgInline()'), html.indexOf('async function adminMostrarAba'));
  assert.match(fn, /if \(_admEnviandoComunicado\) return;/);
  assert.match(fn, /if \(ok\) enviados\+\+; else erros\+\+;/);
  assert.match(fn, /O texto foi mantido/);
  // Só limpa no sucesso total.
  assert.match(fn, /if \(erros === 0\) \{[\s\S]*?textoEl\.value = '';/);
});

test('admin: manutenção completa e registro de ações', () => {
  for (const fn of ['admMigrarNomesLegados', 'admDiagnostico', 'admExportarLista',
    'admAbrirChatModeracao', 'admVerRegistroAcoes', 'admLimparCachePainel']) {
    assert.match(html, new RegExp('async function ' + fn + '\\(\\)'), fn);
    assert.match(html, new RegExp('onclick="' + fn + '\\(\\)"'), fn + ' botão');
  }
  assert.match(html, /async admRegistrarAcao\(acao, alvoUid, alvoNome, detalhe\)/);
  assert.match(html, /async admListarAcoes\(limite\)/);
  assert.match(html, /_admRegistrar\('comunicado'/);
  assert.match(html, /_admRegistrar\('gerar_chave'/);
  // Exportação sem e-mails.
  const exp = html.slice(html.indexOf('async function admExportarLista()'), html.indexOf('async function admAbrirChatModeracao()'));
  assert.doesNotMatch(exp, /u\.email/);
  assert.match(exp, /map-music-usuarios\.csv/);
});

test('admin: acessibilidade, Escape, alvos 44px e erros sem XSS', () => {
  assert.match(html, /id="admin-painel" role="dialog" aria-modal="true" aria-label="Administração"/);
  assert.match(html, /id="modal-adm-acao" role="dialog" aria-modal="true"/);
  assert.match(html, /document\._admEscapeReady/);
  assert.match(html, /aria-label="Recarregar usuários" style="width:44px;height:44px/);
  // Erro de carga via textContent, nunca innerHTML com mensagem crua.
  const carga = html.slice(html.indexOf('async function admCarregar()'), html.indexOf('async function admCarregarMais()'));
  assert.match(carga, /detalhe\.textContent = _admErroTexto\(err\)/);
  assert.doesNotMatch(carga, /innerHTML[\s\S]*?emsg/);
  // Confirmação de ação monta nome via textContent.
  const acao = html.slice(html.indexOf('function admAcao(tipo)'), html.indexOf('// ─── EXCLUIR CONTA'));
  assert.match(acao, /msg\.textContent = c\.msg/);
  assert.doesNotMatch(acao, /innerHTML/);
});

test('admin: regras preparadas restringem ADM e protegem o registro', () => {
  for (const r of [regras, draft]) {
    assert.match(r, /function adminMayChangeAccountStatus\(\)/);
    assert.match(r, /admin\(\) && adminMayChangeAccountStatus\(\) && nomeFixoImutavel\(\)/);
    assert.match(r, /match \/admin_acoes\/\{acaoId\} \{/);
    assert.match(r, /allow get, list: if admin\(\);/);
    const acoes = r.slice(r.indexOf('match /admin_acoes/'));
    assert.match(acoes, /request\.resource\.data\.adminUid == request\.auth\.uid/);
    assert.match(acoes, /allow update, delete: if false;/);
    // Transições espelham o cliente.
    assert.match(r, /atual == 'ativo' && request\.resource\.data\.status == 'bloqueado'/);
    assert.match(r, /request\.resource\.data\.status == 'banido'/);
    assert.match(r, /request\.resource\.data\.status == 'pendente' && !resgatou/);
  }
});
