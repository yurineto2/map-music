'use strict';

// Regressão 2026-12-13: visitante caía da sala via rede após
// segundos/minutos e o anfitrião continuava mostrando "conectado".
// Causas: ping sem pong (anfitrião não detectava silêncio),
// 'disconnected' sem remover o fantasma, visitante só avisando e
// resetando o relógio, e reload do service worker derrubando a
// conexão direta no meio da sala.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('heartbeat ping/pong a cada 5s com timeout de 30s nos dois lados', () => {
  assert.match(html, /var _REDE_PING_MS = 5000;/);
  assert.match(html, /var _REDE_INSTAVEL_MS = 15000;/);
  assert.match(html, /var _REDE_TIMEOUT_MS = 30000;/);
  // visitante responde pong; anfitrião também responde ping do visitante
  assert.match(html, /if \(msg\.tipo === 'ping'\) \{ _redeEnviar\(dc, \{ tipo: 'pong' \}\); return; \}/);
  assert.match(html, /if \(msg\.tipo === 'ping'\) _redeEnviar\(dc, \{ tipo: 'pong' \}\);/);
  assert.match(html, /setInterval\(_redeVerificarPeers, _REDE_PING_MS\)/);
  assert.match(html, /setInterval\(_redeViewerVerificar, _REDE_PING_MS\)/);
});

test('anfitrião remove o fantasma e marca instável antes do timeout', () => {
  assert.match(html, /function _redeRemoverPeer\(id, motivo\)/);
  assert.match(html, /if \(silencio > _REDE_TIMEOUT_MS\) \{\s*\n\s*_redeRemoverPeer\(id,/);
  assert.match(html, /function _redeMarcarInstavel\(id\)/);
  assert.match(html, /instável — aguardando…/);
  // estados de conexão/ICE tratados, não só failed/closed
  assert.match(html, /pc\.oniceconnectionstatechange/);
  assert.match(html, /iceConnectionState === 'disconnected'\) _redeMarcarInstavel\(id\)/);
  assert.match(html, /connectionState === 'disconnected'\) _redeMarcarInstavel\(id\)/);
  // sinal de volta restaura conectado e reenvia o estado
  assert.match(html, /peer\.estado = 'conectado';\s*\n\s*_redeRenderConectados\(\);\s*\n\s*_redeEnviarPresenca\(\);\s*\n\s*_redeEnviarEstadoPara\(dc\);/);
});

test('visitante declara a queda e abre reconexão, sem tela morta', () => {
  assert.match(html, /function _redeViewerVerificar\(\)/);
  assert.match(html, /if \(silencio > _REDE_TIMEOUT_MS\) \{\s*\n\s*_redeViewerCaiu\(/);
  assert.match(html, /function _redeViewerCaiu\(motivo\)/);
  assert.match(html, /id="rede-reconectar-bloco"/);
  assert.match(html, /onclick="redeReconectar\(\)"/);
  assert.match(html, /function redeReconectar\(\)/);
  assert.match(html, /Peça um convite\/código novo ao anfitrião e reconecte/);
  // o comportamento antigo (avisar e resetar o relógio) sumiu
  assert.doesNotMatch(html, /não repete o aviso em rajada/);
  // eventos de conexão antiga não derrubam a conexão nova
  assert.match(html, /if \(_redeViewerPc !== pc\) return;/);
  assert.match(html, /if \(_redeViewerDc !== dc\) return;/);
});

test('reload do service worker nunca derruba sala ativa', () => {
  const trecho = html.slice(html.indexOf("addEventListener('controllerchange'"));
  assert.match(html, /if \(window\._emSala\) return false;/); // reload seguro nunca derruba sala
});

test('tela acesa com o app aberto e heartbeat cobrado ao voltar ao app', () => {
  // wake lock é do app aberto (tests/tela-sempre-ligada.test.js), sem função da sala
  assert.doesNotMatch(html, /_redeWakeLock/);
  assert.match(html, /function ativarWakeLock\(\)/);
  assert.match(html, /function _redeAoVoltar\(\)/);
  assert.match(html, /addEventListener\('visibilitychange', _redeAoVoltar\)/);
  assert.match(html, /addEventListener\('pageshow', _redeAoVoltar\)/);
  assert.match(html, /addEventListener\('online', _redeAoVoltar\)/);
});
