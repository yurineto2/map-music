// Manutenção geral — etapa 4 (Sala Wi-Fi, amigos e avisos), 2026-12-15.
// Causas: visitante sem botão sair (FAB é do anfitrião e a barra antiga
// estava escondida/morta), histórico de avisos sem elemento na tela,
// desconectar sem destravar a rolagem e com toast errado, aba Buscar
// fechando com </div>, nomes de amigos sem escape, busca sem trava de
// corrida, listeners duplicados de notificações e alvos < 44px.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const i = html.indexOf(inicio);
  assert.ok(i > 0, 'não achei ' + inicio);
  const j = html.indexOf(fim, i);
  assert.ok(j > i, 'não achei fim de ' + inicio);
  return html.slice(i, j);
}
function el() {
  return {
    style: {}, innerText: '', textContent: '', value: '', innerHTML: '',
    classList: { _s: new Set(), contains(c) { return this._s.has(c); },
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      toggle(c, v) { v ? this._s.add(c) : this._s.delete(c); } },
    setAttribute() {}, querySelector() { return null; },
  };
}

test('visitante tem Sair da sala visível; anfitrião não vê esse botão', () => {
  assert.match(html, /id="rede-btn-sair-visitante"[^>]*onclick="_salaPainelSair\(\)">Sair da sala/);
  const els = { 'btn-sala': el(), 'rede-btn-sair-visitante': el() };
  const ctx = { isHost: false, isViewer: true, document: { getElementById: id => els[id] || null, body: { classList: { contains: () => false } } },
    _salaFabAtualizar() {}, _salvarCifraSalaAtualizar() {} };
  vm.createContext(ctx);
  vm.runInContext(trecho('function atualizarSyncBar(code)', "document.addEventListener('visibilitychange'"), ctx);
  vm.runInContext('atualizarSyncBar()', ctx);
  assert.strictEqual(els['rede-btn-sair-visitante'].style.display, 'block');
  assert.strictEqual(els['btn-sala'].innerText, 'AO VIVO');
  ctx.isViewer = false; ctx.isHost = true;
  vm.runInContext('atualizarSyncBar()', ctx);
  assert.strictEqual(els['rede-btn-sair-visitante'].style.display, 'none');
  assert.strictEqual(els['btn-sala'].innerText, 'REDE');
});

test('desconectar: visitante sai limpo com toast certo; sem sala não faz nada', () => {
  const chamadas = [];
  const ctx = { isHost: false, isViewer: true,
    _rolagemParar: () => chamadas.push('rolagem'),
    _redeEncerrarHost: () => chamadas.push('encerrar'),
    _redeSairViewer: () => chamadas.push('sair'),
    fecharModal: () => chamadas.push('fechar'),
    mostrarEscolhaSala: () => chamadas.push('escolha'),
    showToast: m => chamadas.push('toast:' + m) };
  vm.createContext(ctx);
  vm.runInContext(trecho('function desconectar()', '// ─── TELEPROMPTER'), ctx);
  vm.runInContext('desconectar()', ctx);
  assert.deepStrictEqual(chamadas, ['rolagem', 'sair', 'fechar', 'escolha', 'toast:Você saiu da sala.']);
  chamadas.length = 0; ctx.isViewer = false;
  vm.runInContext('desconectar()', ctx);
  assert.deepStrictEqual(chamadas, []);
});

test('aviso do anfitrião entra no histórico visível da sala', () => {
  assert.match(html, /id="sala-chat-avisos"/);
  const els = { 'rede-chat-input': Object.assign(el(), { value: 'Repetir refrão' }), 'sala-chat-avisos': el() };
  const ctx = { isHost: true, window: {}, document: { getElementById: id => els[id] || null },
    _redeNomeLocal: () => 'Neto', _redeEnviarAviso: () => {}, showToast: () => {} };
  vm.createContext(ctx);
  vm.runInContext(trecho('function enviarAvisoSalaRede()', '// ── HOST: Escuta mensagens'), ctx);
  vm.runInContext('enviarAvisoSalaRede()', ctx);
  assert.match(els['sala-chat-avisos'].innerHTML, /Repetir refrão/);
  assert.strictEqual(els['rede-chat-input'].value, '');
});

test('amigos: abas são botões, nomes escapados, busca com trava de corrida', () => {
  for (const tab of ['amigos', 'pendentes', 'buscar']) {
    assert.match(html, new RegExp('<button type="button" class="amigos-tab[^"]*" id="atab-' + tab + '"'));
  }
  assert.doesNotMatch(html, /<div class="amigos-tab[ "]/);
  assert.doesNotMatch(html, /amigo-nome">\$\{(u|a)\.nome/);
  assert.match(html, /data-nome="' \+ _ve\(a\.nome \|\| ''\)/);
  assert.match(html, /_seqBusca !== _buscaSeq \|\| _amigoTab !== 'buscar'/);
  assert.match(html, /_amigoTeclaPerfil\(event,this\.dataset\.uid\)/);
});

test('notificações: sem listener duplicado, item responde ao teclado, alvos 44px', () => {
  assert.strictEqual((html.match(/Fechar painel ao clicar fora/g) || []).length, 0);
  assert.match(html, /onkeydown="if\(event\.key===\\'Enter\\'/);
  assert.match(html, /\.notif-btn \{[^}]*width: 44px; height: 44px;/s);
  assert.match(html, /\.notif-clear-btn \{[^}]*min-height:44px;/s);
  assert.match(html, /\.amigo-btn \{\s+min-height:44px;/);
  assert.match(html, /id="btn-sala"[^>]*aria-haspopup="dialog"/);
});

test('lixo da sala removido e handlers da etapa existem', () => {
  assert.doesNotMatch(html, /id="sync-bar"|\.sync-bar|room-code-display|modal-tabs|amigo-convite-card/);
  for (const fn of ['abrirModalSala', 'confirmarCriarSala', 'confirmarEntrarSala', 'redeEntrarCodigoCurto',
    'redeAceitarPedido', 'redeRecusarPedido', 'redeAceitarPedidoNotificacao', 'redeRecusarPedidoNotificacao',
    'redeConvidarAmigo', 'redeAceitarConviteNotificacao', 'enviarAvisoSalaRede', '_salaPainelSair',
    'abrirModalAmigos', 'amigoTab', 'toggleNotifPanel', 'limparNotificacoes']) {
    assert.match(html, new RegExp('function ' + fn + '\\('), fn);
  }
});
