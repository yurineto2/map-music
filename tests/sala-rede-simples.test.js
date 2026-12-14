'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const regras = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.txt'), 'utf8');

test('conexão simples é o caminho principal e QR é reserva recolhida', () => {
  assert.match(html, /id="rede-codigo-curto"/);
  assert.match(html, /Amigos para convidar/);
  assert.match(html, /Pedidos para entrar/);
  assert.match(html, /id="rede-codigo-curto-input"/);
  assert.match(html, /onclick="redeEntrarCodigoCurto\(\)">Entrar com código/);
  assert.match(html, /<details class="rede-reserva">\s*<summary>Reserva sem internet \(QR \/ código longo\)<\/summary>/);
  assert.match(html, /Aceitar e conectar/);
});

test('Firebase só sinaliza; estado continua WebRTC direto', () => {
  assert.match(html, /salas_rede\/' \+ codigo \+ '\/sinais\/' \+ guestUid/);
  assert.match(html, /async redeCriarSalaSimples/);
  assert.match(html, /async redeListarSinais/);
  assert.match(html, /_redeEnviarOfertaSimples/);
  assert.match(html, /_redeCriarRespostaDeConvite\(sinal\.oferta\)/);
  const broadcast = html.slice(html.indexOf('function _broadcastEstadoAgora()'), html.indexOf('function _broadcastEstadoAgora()') + 1600);
  assert.ok(broadcast.indexOf("_salaTransporte === 'rede'") < broadcast.indexOf('atualizarEstadoSala'));
  assert.doesNotMatch(html.slice(html.indexOf('async function _redePollSinaisHost'), html.indexOf('function _redeRenderPedidos')), /atualizarEstadoSala|capturarEstado/);
});

test('convite a amigo e código curto com aceite do anfitrião', () => {
  assert.match(html, /async function redeConvidarAmigo\(nome, amigoUid\)/);
  assert.match(html, /tipo: 'convite_rede'/);
  assert.match(html, /redeAceitarConviteNotificacao/);
  assert.match(html, /status: 'aguardando_host'/);
  assert.match(html, /async function redeAceitarPedido\(guestUid\)/);
  assert.match(html, /async function redeRecusarPedido\(guestUid\)/);
  assert.match(html, /async function redeRecusarConviteSimples\(\)/);
  // Amigos: convidar também na sala via rede.
  assert.match(html, /if \(isHost && typeof redeConvidarAmigo === 'function'\)/);
  assert.doesNotMatch(html, /Sala via rede: convide pelo código\/QR/);
});

test('polling espaçado, backoff e limpeza dos sinais', () => {
  assert.match(html, /pendente \? 4000 : 12000/);
  assert.match(html, /Math\.min\(12000 \* Math\.pow\(2, Math\.min\(_redeSinalErros, 4\)\), 120000\)/);
  assert.match(html, /expiraEm: agora \+ 15 \* 60 \* 1000/);
  assert.match(html, /redeExcluirSinal\(_redeCodigoCurto, peer\.guestUid\)/);
  assert.match(html, /function _redePararSimples\(\)/);
  assert.match(html, /redeExcluirSalaSimples\(codigo\)/);
});

test('regras negadas degradam para QR com mensagem clara', () => {
  assert.match(html, /Publique as regras novas \(arquivo firestore\.rules\.txt\) no Firebase Console/);
  assert.match(html, /enquanto isso, use a reserva por QR abaixo/);
});

test('regras da sinalização: amigo aceito ou código + aceite, expiração curta', () => {
  assert.match(regras, /match \/salas_rede\/\{codigo\}/);
  assert.match(regras, /match \/sinais\/\{guestUid\}/);
  assert.match(regras, /acceptedFriend\(guestUid\)/);
  assert.match(regras, /request\.resource\.data\.status == 'aguardando_host'/);
  assert.match(regras, /expiraEm <= request\.time\.toMillis\(\) \+ 16 \* 60 \* 1000/);
  assert.match(regras, /request\.resource\.data\.tipo in \['convite_sala', 'convite_rede'\]/);
  assert.match(regras, /allow list: if signedIn\(\) && salaPai\(\)\.hostUid == request\.auth\.uid/);
  // Estado da sala não entra na sinalização.
  const trecho = regras.slice(regras.indexOf('match /salas_rede'), regras.indexOf('// Public share links'));
  assert.doesNotMatch(trecho, /'estado'/);
});
