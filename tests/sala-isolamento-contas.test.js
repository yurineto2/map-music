'use strict';

// Regressão 2026-12-13 (foto do Neto na sala via rede):
// 1) barra superior da sala sobreposta ao cabeçalho -> botão flutuante SALA • N
// 2) pílula vermelha do Modo Show ("12/22 ESTAMOS DE PÉ") vazando para a
//    tela principal de quem só está assistindo na sala
// 3) dados de uma conta (pad local etc.) aparecendo para outra conta no
//    mesmo aparelho -> armazenamento escopado por UID

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('sala vira botão flutuante com painel, sem barra no topo', () => {
  assert.match(html, /\.sync-bar\.visible \{ display: none !important; \}/);
  assert.match(html, /id="sala-fab"[^>]*onclick="_salaPainelToggle\(\)"/);
  assert.match(html, /id="sala-fab-texto">SALA</);
  assert.match(html, /id="sala-painel"/);
  assert.match(html, /id="sp-pessoas"/);
  assert.match(html, /function _salaFabAtualizar\(\)/);
  assert.match(html, /'SALA • ' \+ total/);
  assert.match(html, /function _salaPainelSair\(\)/);
  // painel lista pessoas com estado e some no Modo Show
  assert.match(html, /body\.performance-mode #sala-fab\{bottom:calc\(30px/); // acessível também no show (paridade anfitrião/visitante)
  assert.match(html, /_redePeers\[id\]/);
  assert.match(html, /_viewersOnline\[uid\]/);
});

test('pílula do Modo Show não aparece fora do show (nem para viewer)', () => {
  assert.match(html, /body\.performance-mode \.perf-song-indicator \{ display: flex; \}/);
  assert.doesNotMatch(html, /body\.viewer-mode \.perf-song-indicator/);
  assert.doesNotMatch(html, /body\.viewer-mode #perf-font-ctrl/);
});

function carregarCamadaConta(store, uidAnterior) {
  const inicio = html.indexOf('var _CHAVES_CONTA = {');
  const fim = html.indexOf('// ── Gerenciador global de camadas');
  assert.ok(inicio > 0 && fim > inicio);
  const codigo = html.slice(inicio, fim);
  const localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  if (uidAnterior) store['map_uid_v1'] = uidAnterior;
  const fn = new Function('localStorage', codigo + '; return { _lsGet, _lsSet, _contaRawGet, _contaRawSet, _chaveConta };');
  return fn(localStorage);
}

function entrarComo(store, uid) {
  store['map_perfil_v1'] = JSON.stringify({ uid, nome: uid });
  store['map_uid_v1'] = uid;
}

test('duas contas no mesmo aparelho não veem os dados uma da outra', () => {
  const store = {};
  entrarComo(store, 'dono');
  let camada = carregarCamadaConta(store, 'dono');
  camada._lsSet('map_pro_elite_v1', [{ name: 'Música do dono' }]);
  camada._lsSet('map_cal_eventos_v1', [{ titulo: 'Culto' }]);
  camada._contaRawSet('map_sync_queue_v1', JSON.stringify({ pendente: true, uid: 'dono' }));

  // Colega entra no mesmo aparelho: nada do dono aparece.
  entrarComo(store, 'colega');
  camada = carregarCamadaConta(store, 'dono');
  assert.deepEqual(camada._lsGet('map_pro_elite_v1', []), []);
  assert.deepEqual(camada._lsGet('map_cal_eventos_v1', []), []);
  assert.equal(camada._contaRawGet('map_sync_queue_v1'), null);
  camada._lsSet('map_pro_elite_v1', [{ name: 'Música do colega' }]);

  // Dono volta: os dados dele voltam, sem os do colega.
  entrarComo(store, 'dono');
  camada = carregarCamadaConta(store, 'colega');
  assert.deepEqual(camada._lsGet('map_pro_elite_v1', []), [{ name: 'Música do dono' }]);
  assert.deepEqual(camada._lsGet('map_cal_eventos_v1', []), [{ titulo: 'Culto' }]);
});

test('migração: dados antigos vão para a última conta, nunca para outra', () => {
  const store = { map_pro_elite_v1: JSON.stringify([{ name: 'Antiga' }]) };
  entrarComo(store, 'colega');
  let camada = carregarCamadaConta(store, 'dono');
  assert.deepEqual(camada._lsGet('map_pro_elite_v1', []), []);
  assert.ok(store.map_pro_elite_v1, 'legado preservado para o dono');

  entrarComo(store, 'dono');
  camada = carregarCamadaConta(store, 'dono');
  assert.deepEqual(camada._lsGet('map_pro_elite_v1', []), [{ name: 'Antiga' }]);
  assert.equal(store.map_pro_elite_v1, undefined, 'legado movido, não copiado');
});

test('pads locais têm dono e são filtrados por conta', () => {
  assert.match(html, /function _padsEhDaConta\(rec\)/);
  assert.match(html, /rec\.ownerUid===uid/);
  assert.match(html, /ownerUid:_padsDonoAtual\(\)/);
  assert.match(html, /filter\(_padsEhDaConta\)/);
  assert.match(html, /async function _padsLocalApagarConta\(uid\)/);
});

test('logout não apaga dados da conta nem deixa sessão para o próximo', () => {
  const trecho = html.slice(html.indexOf('async function _executarSaida()'));
  const corpo = trecho.slice(0, trecho.indexOf('function _voltarAoCadastro'));
  assert.doesNotMatch(corpo, /removeItem\(k\)[\s\S]{0,200}map_pro_elite_v1/);
  assert.match(corpo, /\['map_perfil_v1', 'map_uid_v1'\]/);
  assert.match(html, /não aparecem para outra pessoa que entrar aqui/);
});
