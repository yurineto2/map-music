'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// Extrai e executa só as funções puras da sala via rede (sem DOM).
const inicio = html.indexOf('// [rede-puro-inicio]');
const fim = html.indexOf('// [rede-puro-fim]');
assert.ok(inicio > 0 && fim > inicio, 'marcadores das funções puras');
const ctx = { TextEncoder, TextDecoder, btoa, atob, console };
vm.createContext(ctx);
vm.runInContext(html.slice(inicio, fim), ctx);

const SDP_EXEMPLO = [
  'v=0',
  'o=- 123456 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=ice-ufrag:AbC1',
  'a=ice-pwd:senhaIceCom22CaracteresOk',
  'a=ice-options:trickle',
  'a=fingerprint:sha-256 AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99',
  'a=setup:actpass',
  'a=mid:0',
  'a=sctp-port:5000',
  'a=candidate:1 1 udp 2113937151 192.168.0.10 54321 typ host generation 0 network-id 1',
  'a=candidate:2 1 udp 2113937151 fe80::1 54322 typ host generation 0 network-id 2',
  'a=candidate:3 1 udp 1677729535 203.0.113.9 60000 typ srflx raddr 192.168.0.10 rport 54321 generation 0',
  'a=end-of-candidates',
  ''
].join('\r\n');

test('código de apresentação guarda só candidatos locais e volta íntegro', () => {
  const codigo = ctx._redeCodificarSinal('convite', 'Neto', SDP_EXEMPLO);
  assert.match(codigo, /^MMREDE1\.[A-Za-z0-9\-_]+$/);
  assert.ok(codigo.length < 900, 'código curto o bastante para QR: ' + codigo.length);
  const dados = ctx._redeDecodificarSinal('  ' + codigo + '\n');
  assert.equal(dados.t, 'convite');
  assert.equal(dados.nome, 'Neto');
  assert.equal(dados.ufrag, 'AbC1');
  assert.equal(dados.cands.length, 2, 'srflx (internet) fica fora');
  assert.ok(dados.cands.every(c => / typ host/.test(c)));
});

test('SDP reconstruído tem o essencial para o DataChannel', () => {
  const dados = ctx._redeDecodificarSinal(ctx._redeCodificarSinal('resposta', 'Músico', SDP_EXEMPLO));
  const sdp = ctx._redeMontarSdp(dados, 'resposta');
  assert.match(sdp, /m=application 9 UDP\/DTLS\/SCTP webrtc-datachannel/);
  assert.match(sdp, /a=ice-ufrag:AbC1/);
  assert.match(sdp, /a=fingerprint:sha-256 AA:BB/);
  assert.match(sdp, /a=setup:active/);
  assert.match(sdp, /a=candidate:1 1 udp .* typ host/);
  assert.match(ctx._redeMontarSdp(dados, 'convite'), /a=setup:actpass/);
});

test('código inválido ou trocado é recusado com mensagem clara', () => {
  assert.throws(() => ctx._redeDecodificarSinal('qualquer coisa'), /não reconhecido/);
  assert.throws(() => ctx._redeDecodificarSinal('MMREDE1.%%%'), /não reconhecido|inválido/);
  const semRede = ctx._redeCodificarSinal('convite', 'X',
    SDP_EXEMPLO.replace(/a=candidate:.*\r\n/g, ''));
  assert.throws(() => ctx._redeDecodificarSinal(semRede), /incompleto/);
});

test('mensagem grande é fragmentada e remonta sem perder nada', () => {
  const grande = JSON.stringify({ tipo: 'estado', texto: 'á'.repeat(40000) });
  const partes = ctx._redeFragmentar(grande);
  assert.ok(partes.length > 1);
  const caixa = {};
  partes.forEach(p => { const m = JSON.parse(p); caixa[m.parte] = m.dados; });
  const remontado = Object.keys(caixa).sort((a, b) => a - b).map(k => caixa[k]).join('');
  assert.equal(remontado, grande);
  assert.equal(ctx._redeFragmentar('{"tipo":"ping"}').join(''), '{"tipo":"ping"}');
});

test('UI só Wi-Fi: sem seletor Firebase, descrição e ajuda ?', () => {
  assert.doesNotMatch(html, /Via Firebase|definirTransporteSala|sala-modo-firebase/);
  assert.match(html, /Sala via Wi-Fi \(rede local\)/);
  assert.match(html, /mesmo Wi-Fi\/roteador/);
  assert.match(html, /onclick="_salaAjudaToggle\(\)"[^>]*>\?<\/button>/);
  // ? cinza e discreto, afastado do X vermelho em destaque (44px)
  assert.match(html, /display:flex;gap:16px;align-items:center/);
  assert.match(html, /onclick="_salaAjudaToggle\(\)"[^>]*color:#94a3b8/);
  assert.doesNotMatch(html, /onclick="_salaAjudaToggle\(\)"[^>]*color:#55d6a8/);
  assert.match(html, /onclick="fecharModal\(\)" aria-label="Fechar" style="width:44px;height:44px[^"]*background:rgba\(220,53,69,\.16\)[^"]*border-radius:12px/);
  assert.match(html, /id="sala-ajuda"/);
  assert.match(html, /Precisa de um <strong>roteador\/Wi-Fi<\/strong>/);
  assert.match(html, /Todo mundo conectado no mesmo Wi-Fi/);
  assert.match(html, /sala-wifi-diagrama/);
  assert.match(html, /ROTEADOR WI-FI/);
  assert.match(html, /sala-wifi-linha/);
  assert.match(html, /id="tab-rede-host"/);
  assert.match(html, /id="tab-rede-entrar"/);
  assert.match(html, /onclick="redeGerarConvite\(\)"/);
  assert.match(html, /onclick="redeAceitarResposta\(\)"/);
  assert.match(html, /onclick="redeGerarResposta\(\)"/);
});

test('transporte via rede é direto, sem STUN e sem gravar estado no Firestore', () => {
  assert.match(html, /new RTCPeerConnection\(\{ iceServers: \[\] \}\)/);
  assert.doesNotMatch(html, /['"]stun:|['"]turn:/i);
  assert.match(html, /createDataChannel\('map-music-sala'/);
  assert.doesNotMatch(html, /atualizarEstadoSala|ouvirSala|entrarSalaFb|criarSalaFb/);
  const broadcast = html.slice(html.indexOf('function broadcastEstado()'), html.indexOf('function broadcastEstado()') + 700);
  assert.match(broadcast, /_broadcastEstadoAgora\(\);/); // imediato, sem debounce
  assert.doesNotMatch(broadcast, /setTimeout/);
});

test('estado pelo payload direto da rede, sem avisos', () => {
  assert.match(html, /function _redeBroadcast\(estado\)/);
  assert.match(html, /\{ tipo: 'estado', estado: estado \}/);
  assert.match(html, /aplicarEstado\(msg\.estado\)/);
  assert.doesNotMatch(html, /_mostrarAvisoBanner|tipo: 'aviso'|tipo === 'aviso'/);
  assert.match(html, /\{ tipo: 'presenca', total:/);
  assert.match(html, /\{ tipo: 'encerrada' \}/);
});

test('sala pela nuvem removida; convite de amigo é via Wi-Fi', () => {
  assert.doesNotMatch(html, /async function criarSala\(\)|async function entrarNaSala\(\)/);
  assert.match(html, /async function convidarAmigo\(nome, amigoUid\)/);
  assert.match(html, /redeConvidarAmigo\(nome, amigoUid\)/);
});

test('pedido de entrada vira notificação do anfitrião com Aceitar/Recusar', () => {
  // Nasce do polling de sinais que o anfitrião já faz: sem escrita nova
  // no Firestore e sem regra nova para republicar.
  assert.match(html, /function _redeSincronizarNotifsPedidos\(pedidos\)/);
  assert.match(html, /_redeSincronizarNotifsPedidos\(pedidos\);/);
  assert.match(html, /adicionarNotif\('pedido_sala',/);
  assert.match(html, /quer entrar na sala/);
  assert.match(html, /label: 'Aceitar',\s*\n\s*fn: "redeAceitarPedidoNotificacao\(/);
  assert.match(html, /label: 'Recusar',\s*\n\s*fn: "redeRecusarPedidoNotificacao\(/);
  assert.match(html, /async function redeAceitarPedidoNotificacao\(guestUid, codigo\)/);
  assert.match(html, /async function redeRecusarPedidoNotificacao\(guestUid, codigo\)/);
  // Só o anfitrião da sala atual aceita/recusa pela notificação.
  assert.match(html, /function _redePedidoNotificacaoValido\(guestUid, codigo\) \{\s*\n\s*var sinal = _redeSinaisHost\[guestUid\];\s*\n\s*return !!\(isHost && _redeSimplesAtivo && codigo && codigo === _redeCodigoCurto/);
  // Sem duplicar a cada polling e sem ressuscitar depois de limpar o sino.
  assert.match(html, /_redePedidosNotificados\[pedidoId\]/);
  assert.match(html, /function _redePedidoNotifId\(codigo, guestUid, criadoEm\)/);
  // Aceito/recusado/expirado/sala encerrada: sai do sino.
  assert.match(html, /_redeRemoverNotifsPedido\(function\(n\) \{ return !atuais\[n\.id\]; \}\);/);
  assert.match(html, /_redeRemoverNotifsPedido\(null\);/);
  // Tocar no corpo não aceita sozinho: quem decide são os botões.
  assert.match(html, /if \(d\.tipo === 'pedido_sala'\) return;/);
});
