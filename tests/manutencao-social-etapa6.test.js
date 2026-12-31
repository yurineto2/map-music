'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const a = html.indexOf(inicio);
  assert.ok(a >= 0, inicio);
  const b = html.indexOf(fim, a);
  assert.ok(b > a, fim);
  return html.slice(a, b);
}

test('música compartilhada: view existe e salvar/fechar ligados', () => {
  for (const id of ['musica-recebida-view','mr-status','mr-nome','mr-meta','mr-lista','mr-acoes'])
    assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(html, /onclick="_salvarMusicaRecebida\(\)"/);
  assert.match(html, /onclick="_fecharMusicaRecebida\(\)"/);
  assert.match(html, /view\.style\.display = 'flex'/);
  assert.match(html, /escapeHtml\(String\(p\.title\|\|'Parte'\)\)/);
});

test('perfil: menus são botões, aria-expanded sincroniza e fechar limpa', () => {
  assert.doesNotMatch(html, /<div[^>]*onclick="(?:document\.getElementById\('perfil-(?:banner|foto)-input'\)|abrirEditor|remover(?:Banner|Foto))/);
  assert.match(html, /\.perfil-menu>button\{/);
  const els = {};
  const mk = (id) => els[id] || (els[id] = { id, style: {}, attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; } });
  const ctx = { document: { getElementById: mk, addEventListener() {} } };
  vm.createContext(ctx);
  vm.runInContext(trecho('function toggleBannerMenu', '// ─── REMOVER FOTOS') +
    '\nthis.toggleBannerMenu=toggleBannerMenu;this.fecharTodosMenusFoto=fecharTodosMenusFoto;', ctx);
  ctx.toggleBannerMenu({ stopPropagation() {} });
  assert.equal(els['banner-menu'].style.display, 'block');
  assert.equal(els['perfil-banner-menu-btn'].attrs['aria-expanded'], 'true');
  ctx.fecharTodosMenusFoto();
  assert.equal(els['banner-menu'].style.display, 'none');
  assert.equal(els['perfil-banner-menu-btn'].attrs['aria-expanded'], 'false');
  assert.match(trecho('function fecharModalPerfil()', '// ─── Toggle PIN'), /fecharTodosMenusFoto\(\)/);
  // Nome fixo preservado
  assert.match(html, /nomeInput\.readOnly = !!nome/);
  assert.match(html, /<label id="perfil-nome-label" for="perfil-nome-input">Nome<\/label>/);
});

test('chat e Escape: alvos 44px e um painel por Escape', () => {
  assert.match(html, /\.chat-global-close \{[^}]*width: 44px; height: 44px;/s);
  assert.match(html, /\.chat-global-respondendo-cancelar \{[^}]*width: 44px; height: 44px;/s);
  const imediatos = html.match(/stopImmediatePropagation\(\)/g) || [];
  assert.ok(imediatos.length >= 5, 'chat/amigos/notif/admin/perfil/calendário');
});

test('calendário: células/lista/chips botões, excluir confirma, sem id duplicado', () => {
  assert.doesNotMatch(html, /id="cal-btn-deletar"[^>]*id="cal-delete-label"/);
  assert.match(html, /<span id="cal-delete-label">Excluir<\/span>/);
  assert.match(html, /createElement\(dia \? 'button' : 'div'\)/);
  assert.match(html, /min-height:44px/);
  assert.match(trecho('function _renderTiposForm()', 'function _calSelecionarTipo'), /type="button" aria-pressed=/);
  assert.match(trecho('function _renderNotifsForm()', 'function _calToggleNotif'), /type="button" aria-pressed=/);
  assert.match(html, /function _modalConfirmar\(/);
  assert.match(trecho('async function calDeletarEvento()', '// ── Push notifications'), /await _modalConfirmar\('Excluir evento\?'/);
});

test('admin: recarregar/abas com type, aria e alvo 44px; voltar limpa subpainel', () => {
  assert.match(html, /<button type="button" id="adm-reload-btn" aria-label="Recarregar usuários"[^>]*width:44px;height:44px/);
  for (const id of ['adm-tab-usuarios','adm-tab-msg','adm-tab-manutencao','adm-tab-voltar'])
    assert.match(html, new RegExp('<button type="button" aria-pressed="false" id="' + id + '"'));
  assert.match(trecho('function admNavSel(id)', '// ── Comunicado inline'), /setAttribute\('aria-pressed'/);
  assert.match(trecho('async function adminMostrarAba(aba)', '// ── Manutenção:'), /admNavSel\('usuarios'\)/);
});

test('handlers da etapa apontam para funções existentes', () => {
  for (const fn of ['toggleBannerMenu','toggleFotoMenu','fecharChatGlobal','enviarChatGlobal',
    'amigoTab','fecharModalAmigos','abrirCalendario','calNavMes','abrirFormEvento','calSalvarEvento',
    'admCarregar','admNavSel','adminMostrarAba','admEnviarMsgInline','admDiagnostico','admExportarLista'])
    assert.match(html, new RegExp('function ' + fn + '\\('), fn);
});
