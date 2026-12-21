'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('graça offline exige confirmação prévia neste aparelho, com validade', () => {
  assert.match(html, /_ACESSO_CACHE_KEY = 'map_acesso_confirmado_v1'/);
  assert.match(html, /_ACESSO_GRACA_MS = 14 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(html, /function _registrarAcessoConfirmado\(uid, status, admin\)/);
  assert.match(html, /function _acessoOfflineValido\(uid\)/);
  // Status diferente de ativo confirmado pelo servidor derruba a graça.
  assert.match(html, /localStorage\.removeItem\(_ACESSO_CACHE_KEY\)/);
});

test('falha de rede entra offline; sessão inválida encerra sem loop', () => {
  assert.match(html, /function _erroAcessoTransitorio\(e\)/);
  assert.match(html, /function _erroSessaoDefinitivo\(e\)/);
  assert.match(html, /INVALID_REFRESH_TOKEN\|TOKEN_EXPIRED\|USER_NOT_FOUND\|USER_DISABLED/);
  assert.match(html, /function _entrarOfflineSePermitido\(uid, erro\)/);
  assert.match(html, /Sem conexão — usando dados salvos neste aparelho/);
  assert.match(html, /window\._reconfirmarAcesso = _checarStatus/);
});

test('boot, PIN, login e checagem periódica usam a graça offline', () => {
  const usos = html.match(/_entrarOfflineSePermitido\(/g) || [];
  // definição + boot + PIN + login
  assert.ok(usos.length >= 4, 'usos de _entrarOfflineSePermitido: ' + usos.length);
  const registros = html.match(/_registrarAcessoConfirmado\(/g) || [];
  assert.ok(registros.length >= 5, 'registros de confirmação: ' + registros.length);
});

test('cota esgotada (429) não é disfarçada de falha de rede', () => {
  // _getComRetry lança 429 na hora, com status real, sem retries.
  assert.match(html, /r\.status === 403 \|\| r\.status === 401 \|\| r\.status === 429/);
  assert.match(html, /ultimoErroHttp/);
  // 429 conta como transitório para a graça offline, com motivo próprio.
  assert.match(html, /status === 429/);
  assert.match(html, /function _motivoFalhaAcesso\(e\)/);
  assert.match(html, /limite diário gratuito/);
  assert.match(html, /Servidor no limite diário — usando dados salvos neste aparelho/);
  // Reconfirmação espaçada e polling social menos frequente (economia de cota).
  assert.match(html, /30 \* 60 \* 1000/);
  assert.match(html, /'solicitacoes'.*60000/);
  // Notificações: 45s no uso comum; 5s com painel/Amigos/Sala abertos
  // para convite aparecer quase na hora. Background pausa sem consultar.
  assert.match(html, /return rapido \? 5000 : 45000;/);
});
