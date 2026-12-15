'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('fundo só começa depois do acesso confirmado neste boot', () => {
  assert.match(html, /function _marcarAcessoConfirmadoAgora\(uid\)/);
  assert.match(html, /function _acessoConfirmadoPara\(uid\)/);
  assert.match(html, /mm-acesso-confirmado/);
  // Presença, perfil público, backup, solicitações, chat e admin gated.
  assert.match(html, /function _fbMarcarOnline[\s\S]{0,600}_acessoConfirmadoPara\(uid\)/);
  assert.match(html, /function _publicarPerfilAposAcesso\(\)[\s\S]{0,500}_acessoConfirmadoPara\(uid\)/);
  assert.match(html, /function _backupInicialAposAcesso\(\)[\s\S]{0,600}_acessoConfirmadoPara\(uidConfirmado\)/);
  assert.match(html, /function _iniciarListenerSolicitacoes\(\)[\s\S]{0,600}_acessoConfirmadoPara\(uid\)/);
  assert.match(html, /function _chatGlobalPodeUsar\(\)[\s\S]{0,400}_acessoConfirmadoPara\(uid\)/);
  assert.match(html, /function _processarFilaSync\(\)[\s\S]{0,600}_acessoConfirmadoPara\(fila\.uid\)/);
  // Provisório por cota não confirma; graça de conta confirmada, sim.
  assert.match(html, /function _entrarProvisorioCota[\s\S]{0,300}_limparAcessoConfirmadoAgora\(uid\)/);
  assert.match(html, /function _entrarOfflineSePermitido[\s\S]{0,300}_marcarAcessoConfirmadoAgora\(uid\)/);
  // Checagem periódica não compete com a decisão inicial do boot.
  assert.match(html, /!_acessoConfirmadoPara\(uid\) && !_emAcessoProvisorio\(uid\)/);
});

test('403/401/429 sem retry e sem toast genérico de regras', () => {
  assert.doesNotMatch(html, /Firestore bloqueado \(403\)\. Verifique as Regras/);
  assert.match(html, /code === 403 \|\| code === 401 \|\| code === 429/);
  assert.match(html, /window\._ultimoErroFirestore/);
  // Polling social recua forte em 403 e 429; presença tem backoff próprio.
  assert.match(html, /e\.status === 429\) \? 10 : \(e && e\.status === 403\) \? 8/);
  assert.match(html, /_presencaProximaTentativa/);
  assert.match(html, /_presencaFalhas/);
});

test('perfil público ausente (403) não trava o dono antes do privado', () => {
  assert.match(html, /Perfil público ainda inexistente responde 403/);
  assert.match(html, /if \(!e \|\| e\.status !== 403\) throw e;\s*\n\s*if \(!ehDono\) return null;/);
});

test('motivo da falha é único e certo: cota, permissão, sessão ou offline', () => {
  const ini = html.indexOf('function _motivoFalhaAcesso(e) {');
  const fim = html.indexOf('function _ehCotaEsgotada(e) {', ini);
  assert.ok(ini > 0 && fim > ini);
  const fn = new Function('navigator',
    html.slice(ini, fim) + '\nreturn _motivoFalhaAcesso;')({ onLine: true });
  assert.match(fn({ status: 429 }), /limite diário/);
  assert.match(fn({ codigoFirestore: 'RESOURCE_EXHAUSTED' }), /limite diário/);
  assert.match(fn({ status: 403, message: 'network' }), /permissão negada/);
  assert.match(fn({ codigoFirestore: 'PERMISSION_DENIED' }), /permissão negada/);
  assert.match(fn({ status: 401 }), /sessão expirou/);
  assert.match(fn({ codigoFirestore: 'UNAUTHENTICATED' }), /sessão expirou/);
  assert.match(fn({ status: 503 }), /temporariamente indisponível/);
  assert.match(fn(new Error('failed to fetch')), /Sem conexão/);
  // 403 nunca vira "sem conexão", mesmo com mensagem de rede junto.
  assert.doesNotMatch(fn({ status: 403, message: 'sem conexão' }), /Sem conexão com a internet/);
});

test('erro real do Firestore é preservado (status + código)', () => {
  assert.match(html, /httpErr\.codigoFirestore/);
  assert.match(html, /e403\.codigoFirestore = codigoFs/);
  assert.match(html, /err\.codigoFirestore/);
  // Tela de falha recebe o erro inteiro, não só a mensagem.
  assert.match(html, /_mostrarTelaFalhaAcesso\(e\);/);
});
