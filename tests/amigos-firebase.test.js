'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const regras = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.txt'), 'utf8');

function trecho(inicio, fim) {
  const a = html.indexOf(inicio);
  const b = html.indexOf(fim, a);
  assert.ok(a > 0 && b > a, inicio);
  return html.slice(a, b);
}

test('primeira solicitação: documento ausente (403) não bloqueia o envio', () => {
  // Causa do relato 2026-12-14: enviarSolicitacao lia solicitacoes/{id}
  // antes de criar; documento ausente responde 403 (regra depende do
  // conteúdo) e o envio morria antes da escrita.
  assert.match(html, /async function _getOpcional\(path\)/);
  assert.match(html, /e\.status === 403 \|\| e\.status === 404\)\) return null;/);
  const enviar = trecho('async enviarSolicitacao(deUid', 'async aceitarSolicitacao(solId)');
  assert.match(enviar, /_getOpcional\('solicitacoes\/' \+ id\)/);
  assert.match(enviar, /_getOpcional\('solicitacoes\/' \+ idInverso\)/);
  assert.doesNotMatch(enviar, /await _get\('solicitacoes\//);
  // Criação limpa, sem merge, só se ainda não existir.
  assert.match(enviar, /_set\('solicitacoes\/' \+ id, dados, false, 2, true, true\)/);
});

test('forma do documento de solicitação bate com as regras publicadas', () => {
  const enviar = trecho('async enviarSolicitacao(deUid', 'async aceitarSolicitacao(solId)');
  for (const campo of ['de', 'deNome', 'deInst', 'para', 'paraNome', 'paraInst', 'status']) {
    assert.match(enviar, new RegExp('\\b' + campo + ':'));
  }
  assert.match(enviar, /status: 'pendente'/);
  assert.match(enviar, /deNome: String\(deNome \|\| ''\)\.slice\(0, 80\)/);
  assert.match(enviar, /deInst: String\(deInst \|\| ''\)\.slice\(0, 60\)/);
  // Regras: só esses campos, remetente autenticado, status pendente.
  assert.match(regras, /match \/solicitacoes\/\{solId\}/);
  assert.match(regras, /'de','deNome','deInst','para','paraNome','paraInst','status'/);
  assert.match(regras, /solId == request\.auth\.uid \+ '_' \+ request\.resource\.data\.para/);
});

test('estados da amizade têm mensagem clara, sem culpar o usuário', () => {
  const enviar = trecho('async enviarSolicitacao(deUid', 'async aceitarSolicitacao(solId)');
  for (const code of ['ja_amigos', 'ja_pendente', 'recebida_pendente', 'permissao', 'cota', 'rede']) {
    assert.match(enviar, new RegExp("code: '" + code + "'"));
  }
  const ui = trecho('async function enviarSolicitacaoFb(', '// ── Pendentes');
  assert.match(ui, /Você já enviou uma solicitação para/);
  assert.match(ui, /já são amigos/);
  assert.match(ui, /já te enviou uma solicitação\. Aceite na aba Pendentes/);
  assert.match(ui, /Servidor no limite diário/);
  assert.doesNotMatch(ui, /Verifique as Regras/);
  // Reenvio após recusa apaga e cria limpo (documento antigo com campos
  // extras era recusado pelo hasOnly das regras na atualização).
  assert.match(enviar, /existente\.status === 'recusado'/);
  assert.match(enviar, /_delete\('solicitacoes\/' \+ id\)/);
});

test('aceitar/recusar só pelo destinatário, com retorno tipado', () => {
  const aceitar = trecho('async aceitarSolicitacao(solId)', 'async recusarSolicitacao(solId)');
  assert.match(aceitar, /solId\.endsWith\('_' \+ uid\)/);
  assert.match(aceitar, /atual\.para !== uid/);
  assert.match(aceitar, /\{ status: 'aceito' \}/);
  const recusar = trecho('async recusarSolicitacao(solId)', 'ouvirSolicitacoes(uid, callback)');
  assert.match(recusar, /\{ status: 'recusado' \}/);
  // Regras continuam exigindo destinatário + pendente.
  assert.match(regras, /resource\.data\.para == request\.auth\.uid\n\s+&& resource\.data\.status == 'pendente'/);
});

test('UID de amigos vem da sessão e listener troca de conta', () => {
  const getUid = trecho('function _getUid() {', 'function _getProfileId()');
  assert.match(getUid, /window\._fb\.sessaoUid\(\)/);
  assert.ok(getUid.indexOf('sessaoUid') < getUid.indexOf('map_perfil_v1'));
  const listener = trecho('function _iniciarListenerSolicitacoes() {', 'function _atualizarBadgesAmigos()');
  assert.match(listener, /_amigosListenerUid === uid/);
  assert.match(listener, /if \(!uid \|\| !sessaoUid \|\| uid !== sessaoUid\) return;/);
  // "Enviada" vem do servidor, não só da memória da sessão.
  assert.match(html, /async listarSolicitacoesEnviadas\(uid\)/);
  assert.match(html, /await _atualizarSolEnviadas\(\);\s*await _renderAmigos\(\);/);
});

test('primeira entrada na sala Firebase: participante ausente não barra', () => {
  const entrar = trecho('async entrarSalaFb(codigo, viewerUid, viewerNome)', 'async sairSalaFb(codigo, viewerUid)');
  assert.match(entrar, /const atualData = await _getOpcional\(participantePath\);/);
  assert.doesNotMatch(entrar, /_getComRetry\(participantePath/);
  // Presença expirada recria em vez de ficar invisível.
  const renovar = trecho('async renovarPresencaSala(codigo, viewerUid, viewerNome)', 'async entrarSalaFb(codigo');
  assert.match(renovar, /_getOpcional\(path\)/);
  assert.match(renovar, /await _delete\(path\);/);
});

test('convite de sala Firebase tem botão de entrar na notificação', () => {
  assert.match(html, /n\.tipo === 'convite_sala'/);
  assert.match(html, /label: 'Entrar na sala'/);
  assert.match(html, /async function entrarSalaPorConviteFirebase\(codigo\)/);
  const convite = trecho('async function entrarSalaPorConviteFirebase(codigo)', '// ── VIEWER: Entrar na Sala');
  assert.match(convite, /definirTransporteSala\('firebase'\);/);
  assert.match(convite, /await entrarNaSala\(\);/);
  // Forma da notificação bate com as regras (amigo aceito + sala do host).
  assert.match(regras, /request\.resource\.data\.tipo in \['convite_sala', 'convite_rede'\]/);
  assert.match(regras, /acceptedFriend\(request\.resource\.data\.para\)/);
});

test('sem código morto da coleção antiga de amigos', () => {
  assert.doesNotMatch(html, /_delete\('amigos\//);
});
