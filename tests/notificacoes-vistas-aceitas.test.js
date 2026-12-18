const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function montar() {
  const inicio = html.indexOf('function _notifResolvida');
  const fim = html.indexOf('function toggleNotifPanel');
  assert.ok(inicio > 0 && fim > inicio);
  const badge = { innerText: '', classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); } } };
  const contexto = {
    console,
    notificacoes: [
      { id: 'p1', tipo: 'pedido_sala', titulo: 'Ana quer entrar', lida: true, estado: 'vista',
        action: { label: 'Aceitar', fn: 'x()' }, action2: { label: 'Recusar', fn: 'y()' },
        destino: { tipo: 'pedido_sala', guestUid: 'ana', codigo: '1234' } },
      { id: 'n1', tipo: 'alert', titulo: 'Novo aviso', lida: false, estado: 'nova' },
      { id: 'v1', tipo: 'event', titulo: 'Já visto', lida: true, estado: 'vista' },
    ],
    salvarNotifs() {}, renderNotifPanel() {},
    document: { getElementById: () => badge },
  };
  vm.createContext(contexto);
  vm.runInContext(html.slice(inicio, fim), contexto);
  return { contexto, badge };
}

test('badge conta não vista e pendente, não vista nem histórico', () => {
  const { contexto, badge } = montar();
  contexto.atualizarBadge();
  assert.equal(badge.innerText, 2); // pedido pendente visto + aviso novo
  contexto.marcarNotifsResolvidas(n => n.id === 'p1', 'aceita');
  contexto.atualizarBadge();
  assert.equal(badge.innerText, 1);
  const p1 = contexto.notificacoes.find(n => n.id === 'p1');
  assert.equal(p1.estado, 'aceita');
  assert.equal(p1.action, undefined);
  assert.equal(p1.action2, undefined);
});

test('expirada pode virar aceita, aceita não volta atrás', () => {
  const { contexto } = montar();
  contexto.marcarNotifsResolvidas(n => n.id === 'p1', 'expirada');
  contexto.marcarNotifsResolvidas(n => n.id === 'p1', 'aceita');
  assert.equal(contexto.notificacoes[0].estado, 'aceita');
  contexto.marcarNotifsResolvidas(n => n.id === 'p1', 'recusada');
  assert.equal(contexto.notificacoes[0].estado, 'aceita');
});

test('render: histórico, chip Aceito, vista apagadinha, sem botões resolvidos', () => {
  assert.match(html, /notif-historico-titulo">Histórico</);
  assert.match(html, /'Aceito'/);
  assert.match(html, /notif-vista/);
  assert.match(html, /if \(!resolvida && n\.action/);
  assert.match(html, /grupo\(a\) - grupo\(b\)/);
});

test('botões Aceitar/Recusar menores, iguais e alinhados', () => {
  assert.match(html, /\.notif-acoes \{ display: flex; gap: 8px;/);
  assert.match(html, /\.notif-acao-btn \{\s*flex: 1 1 0;[^}]*height: 40px; min-height: 40px;/);
  assert.match(html, /class="notif-acao-btn primaria"/);
  assert.match(html, /class="notif-acao-btn secundaria"/);
  assert.doesNotMatch(html, /min-height:44px;padding:8px 16px;border-radius:10px;background:rgba\(10,158,110/);
});

test('aceitar/recusar sala e convite resolvem para o histórico', () => {
  assert.match(html, /\}, 'aceita'\);/);
  assert.match(html, /\}, 'recusada'\);/);
  assert.match(html, /redeAceitarConviteNotificacao\('" \+ convite\.codigo/);
  // pedido que sai da lista vira expirado, não some
  assert.match(html, /estado \|\| 'expirada'/);
});
