const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');

test('convite rápido com painel aberto; uso comum economiza cota', () => {
  assert.match(html, /#notif-panel\.show, #modal-amigos\.show, #modal-sala\.show/);
  assert.match(html, /return rapido \? 5000 : 45000;/);
  assert.match(html, /_notificacoesListener\.acordar\(\)/);
  const poll = html.slice(html.indexOf('function _pollQuery'), html.indexOf('// ── API pública'));
  assert.match(poll, /if \(window\._appPaused \|\|/);
  assert.match(poll, /e\.status === 429/); // cota: recua, não martela
});

test('listener de convites não depende de nome no perfil e tenta de novo ao voltar', () => {
  const ready = html.slice(html.indexOf("window.addEventListener('firebase-ready'"), html.indexOf('let _admCadastrosWatchStarted'));
  assert.match(ready, /_iniciarListenerSolicitacoes\(\);/);
  assert.ok(!/if \(perfil\.nome\) \{[^}]*_iniciarListenerSolicitacoes/.test(ready),
    'listener fora do if do nome');
  assert.match(ready, /visibilitychange/);
  assert.match(ready, /addEventListener\('online'/);
});

test('convite repetido não é engolido pelo dedupe de título/descrição', () => {
  assert.match(html, /const duplicado = !action && notificacoes\.find/);
  assert.match(html, /_convitesBannerMostrados/);
});

test('aceitar/recusar direto na notificação, sem painel de sala', () => {
  assert.match(html, /label: 'Aceitar'/);
  assert.match(html, /label: 'Recusar',\s+fn: "redeRecusarConviteNotificacao\(/);
  assert.match(html, /n\.action2 && n\.action2\.label && n\.action2\.fn/);
  const aceitar = html.slice(html.indexOf('function redeAceitarConviteNotificacao'),
    html.indexOf('async function redeAceitarConviteSimples'));
  assert.ok(!aceitar.includes('abrirModalSala'), 'não abre painel de sala');
  assert.match(aceitar, /redeAceitarConviteSimples\(\)/);
  assert.match(aceitar, /function redeRecusarConviteNotificacao/);
  // ao conectar, fecha painéis e cai na tela principal como visitante
  assert.match(html, /Conectado à sala de ' \+ \(_redeHostNome \|\| 'anfitrião'\) \+ ' — modo visualização'/);
  assert.match(html, /_msSala\.classList\.contains\('show'\)/);
});
