'use strict';

// Proteção e recuperação de dados — 2026-12-15.
// Causa do risco: biblioteca nascendo vazia na tela (escopo de conta/UID
// local limpo ou conta trocada) podia subir backup vazio por cima do
// backup bom na nuvem, sem cópia anterior para voltar. Neto esclareceu
// que os dados voltaram e provavelmente foi página desatualizada; a
// proteção é preventiva e não pode apagar nem mesclar nada sozinha.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

const eq = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg);

function trecho(inicio, fim) {
  const a = html.indexOf(inicio);
  assert.ok(a >= 0, inicio);
  const b = html.indexOf(fim, a);
  assert.ok(b > a, fim);
  return html.slice(a, b);
}

function contextoBackup(cloudInicial, snapshotOk) {
  const estado = { cloud: cloudInicial, writes: [], snapshots: [] };
  const ctx = {
    console,
    TextEncoder,
    window: {},
    _authSession: { uid: 'uid1' },
    showToast() {},
    _getComRetry: async () => {
      if (estado.cloud instanceof Error) throw estado.cloud;
      return estado.cloud;
    },
    _set: async (path, data, merge) => {
      estado.writes.push({ path, data, merge });
      return true;
    }
  };
  ctx.window._backupAnteriorLocalSalvar = dados => {
    estado.snapshots.push(dados);
    return snapshotOk !== false;
  };
  vm.createContext(ctx);
  vm.runInContext(
    trecho('function _backupErroProtecao', '\n  window._fb = {') +
    '\nwindow._fb = {' +
    trecho('async backupMusicas', '\n\n    // ── Sala via rede simples:') +
    '\n};', ctx);
  return { ctx, estado };
}

const nuvemCheia = () => ({
  encontrado: true,
  data: {
    musicas: JSON.stringify([{ id: 1, name: 'Antiga' }]),
    eventos: JSON.stringify([{ id: 9, nome: 'Culto' }]),
    total: 1, totalEventos: 1, updatedAt: 100
  }
});

test('backup vazio nunca sobrescreve nuvem com dados (helper real)', async () => {
  const { ctx, estado } = contextoBackup(nuvemCheia());
  assert.equal(await ctx.window._fb.salvarBackupCompleto('uid1', [], []), false);
  assert.equal(estado.writes.length, 0, 'nenhuma escrita com backup vazio');
  assert.equal(ctx.window._ultimoErroBackupProtecao.codigo, 'VAZIO');

  // Sair da conta com local vazio preserva a nuvem sem ficar preso.
  assert.equal(await ctx.window._fb.salvarBackupCompleto('uid1', [], [], {
    protegerSemSobrescrever: true
  }), true);
  assert.equal(estado.writes.length, 0);

  // Parcial vazio também não apaga a lista correspondente.
  assert.equal(await ctx.window._fb.backupMusicas('uid1', []), false);
  assert.equal(estado.writes.length, 0);
});

test('sobrescrita guarda cópia anterior na nuvem e neste aparelho', async () => {
  const { ctx, estado } = contextoBackup(nuvemCheia());
  const ok = await ctx.window._fb.salvarBackupCompleto(
    'uid1', [{ id: 2, name: 'Nova' }], [{ id: 10, nome: 'Vigília' }]);
  assert.equal(ok, true);
  assert.equal(estado.writes.length, 1);
  const musicas = JSON.parse(estado.writes[0].data.musicas);
  const eventos = JSON.parse(estado.writes[0].data.eventos);
  eq(musicas.atual.map(m => m.name), ['Nova']);
  eq(musicas.anterior.map(m => m.name), ['Antiga']);
  assert.equal(musicas.anteriorUpdatedAt, 100);
  eq(eventos.anterior.map(e => e.nome), ['Culto']);
  assert.equal(estado.snapshots.length, 1, 'snapshot local antes de sobrescrever');
  eq(estado.snapshots[0].musicas.map(m => m.name), ['Antiga']);

  // A leitura seguinte enxerga atual + anterior para restaurar um passo.
  estado.cloud = { encontrado: true, data: estado.writes[0].data };
  const verificado = await ctx.window._fb.verificarBackup('uid1');
  assert.equal(verificado.status, 'ok');
  eq(verificado.backup.musicas.map(m => m.name), ['Nova']);
  eq(verificado.backup.anterior.musicas.map(m => m.name), ['Antiga']);
});

test('leitura com erro ou backup inválido bloqueia a escrita', async () => {
  const erro = new Error('HTTP 429'); erro.status = 429;
  let { ctx, estado } = contextoBackup(erro);
  assert.equal(await ctx.window._fb.salvarBackupCompleto(
    'uid1', [{ id: 2, name: 'Nova' }], []), false);
  assert.equal(estado.writes.length, 0, 'sem subir no escuro');
  assert.equal(ctx.window._ultimoErroBackupProtecao.codigo, 'LEITURA');

  ({ ctx, estado } = contextoBackup({
    encontrado: true,
    data: { musicas: '{quebrado', eventos: '[]', updatedAt: 100 }
  }));
  assert.equal(await ctx.window._fb.salvarBackupCompleto(
    'uid1', [{ id: 2, name: 'Nova' }], []), false);
  assert.equal(estado.writes.length, 0);
  assert.equal(ctx.window._ultimoErroBackupProtecao.codigo, 'INVALIDO');

  // Reparo só manual/confirmado, guardando a cópia bruta antes.
  assert.equal(await ctx.window._fb.salvarBackupCompleto(
    'uid1', [{ id: 2, name: 'Nova' }], [],
    { permitirSobrescreverInvalido: true }), true);
  assert.equal(estado.writes.length, 1);
  assert.equal(estado.snapshots[0].raw.musicas, '{quebrado');
});

test('sem espaço para anterior na nuvem, snapshot local é obrigatório', async () => {
  const grandeAntiga = [{ id: 1, name: 'A'.repeat(500000) }];
  const grandeNova = [{ id: 2, name: 'B'.repeat(500000) }];
  const cloud = {
    encontrado: true,
    data: {
      musicas: JSON.stringify(grandeAntiga), eventos: '[]', updatedAt: 100
    }
  };

  let { ctx, estado } = contextoBackup(cloud, false);
  assert.equal(await ctx.window._fb.salvarBackupCompleto('uid1', grandeNova, []), false);
  assert.equal(estado.writes.length, 0, 'sem snapshot, nada sobrescreve');
  assert.equal(ctx.window._ultimoErroBackupProtecao.codigo, 'SNAPSHOT');

  ({ ctx, estado } = contextoBackup(cloud, true));
  assert.equal(await ctx.window._fb.salvarBackupCompleto('uid1', grandeNova, []), true);
  assert.ok(Array.isArray(JSON.parse(estado.writes[0].data.musicas)),
    'atual sobe em formato simples quando o envelope não cabe');
  assert.equal(estado.snapshots[0].musicas[0].id, 1, 'anterior ficou neste aparelho');
});

function contextoConta(store, sessaoUid) {
  const localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    key: i => Object.keys(store)[i] || null,
    get length() { return Object.keys(store).length; }
  };
  const ctx = {
    console,
    localStorage,
    window: { _fb: { sessaoUid: () => sessaoUid } }
  };
  vm.createContext(ctx);
  vm.runInContext(
    trecho('var _CHAVES_CONTA = {', '// ── Gerenciador global de camadas') +
    '\nthis.api = { _uidContaLocal, _chaveConta, _lsGet, _lsSet, _contaRawGet,' +
    ' _backupAnteriorLocalSalvar, _backupAnteriorLocalLer,' +
    ' _backupEscoposLocais, _mesclarDadosRecuperados };', ctx);
  return ctx.api;
}

test('escopo local segue a sessão e snapshot não vaza entre contas', () => {
  const store = {
    map_perfil_v1: JSON.stringify({ uid: 'dono' }),
    map_uid_v1: 'dono'
  };
  // Perfil/map_uid apontam para o dono, mas a sessão é do colega: o
  // escopo é o da sessão, sem mostrar nem gravar nos dados do dono.
  let api = contextoConta(store, 'colega');
  assert.equal(api._uidContaLocal(), 'colega');
  assert.equal(api._chaveConta('map_pro_elite_v1'), 'map_pro_elite_v1::colega');
  api._lsSet('map_pro_elite_v1', [{ id: 2, name: 'Do colega' }]);

  api = contextoConta(store, 'dono');
  eq(api._lsGet('map_pro_elite_v1', []), []);
  assert.equal(api._backupAnteriorLocalSalvar({
    uid: 'dono', musicas: [{ id: 1, name: 'Antiga' }], eventos: [],
    updatedAt: 100, origem: 'nuvem'
  }), true);
  assert.equal(api._backupAnteriorLocalLer().musicas[0].name, 'Antiga');

  api = contextoConta(store, 'colega');
  assert.equal(api._backupAnteriorLocalLer(), null, 'snapshot do dono invisível');
  eq(api._lsGet('map_pro_elite_v1', []).map(m => m.name), ['Do colega']);
});

test('scanner lista escopos órfãos e mesclagem só adiciona o que falta', () => {
  const store = {
    map_perfil_v1: JSON.stringify({ uid: 'dono' }),
    map_uid_v1: 'dono',
    'map_pro_elite_v1::dono': JSON.stringify([{ id: 1, name: 'Atual' }]),
    'map_pro_eventos_v1::dono': JSON.stringify([{ id: 9, nome: 'Culto' }]),
    map_pro_elite_v1: JSON.stringify([{ id: 3, name: 'Legada' }]),
    'map_pro_elite_v1::sem-conta': JSON.stringify([{ id: 4, name: 'Sem conta' }]),
    'map_pro_eventos_v1::sem-conta': JSON.stringify([{ id: 10, nome: 'Vigília' }]),
    'map_pro_elite_v1::outro': JSON.stringify([{ id: 1, name: 'Velha' }, { id: 5, name: 'Nova' }])
  };
  const api = contextoConta(store, 'dono');
  const escopos = api._backupEscoposLocais();
  eq(escopos.map(e => e.id).sort(), ['legado', 'outro', 'sem-conta']);
  assert.ok(!escopos.some(e => e.id === 'dono'), 'conta atual fora do scanner');
  const semConta = escopos.find(e => e.id === 'sem-conta');
  assert.equal(semConta.totalMusicas, 1);
  assert.equal(semConta.totalEventos, 1);

  const mesclado = api._mesclarDadosRecuperados(
    { musicas: [{ id: 1, name: 'Atual' }], eventos: [{ id: 9, nome: 'Culto' }] },
    escopos.find(e => e.id === 'outro'));
  eq(mesclado.musicas.map(m => m.name), ['Atual', 'Nova'],
    'atual manda no conflito e o que falta entra');

  // Mesclar exige confirmação e nunca apaga a origem.
  const mesclar = trecho('async function _mesclarEscopoRecuperado',
    'function _abrirRecuperacaoLocal()');
  assert.ok(mesclar.indexOf('await _modalConfirmar') <
    mesclar.indexOf('_mesclarDadosRecuperados'));
  assert.doesNotMatch(mesclar, /removeItem/);
});

function contextoSync({ songs, eventos, cloud }) {
  const store = {
    map_sync_queue_v1: JSON.stringify({ pendente: true, uid: 'uid1', rev: 1, tentativas: 0 })
  };
  const chamadas = { verificar: 0, subir: 0 };
  const ctx = {
    console, setTimeout, clearTimeout,
    songs, eventos,
    navigator: { onLine: true },
    window: {
      _acessoConfirmadoPara: () => true,
      _fb: {
        verificarBackup: async () => { chamadas.verificar++; return cloud; },
        salvarBackupCompleto: async () => { chamadas.subir++; return true; }
      }
    },
    document: {},
    _contaRawGet: k => (k in store ? store[k] : null),
    _contaRawSet: (k, v) => { store[k] = String(v); },
    _contaRawRemove: k => { delete store[k]; },
    _lsGet: (k, d) => {
      if (k === 'map_pro_eventos_v1') return store[k] ? JSON.parse(store[k]) : eventos;
      return d;
    },
    _lsSet: (k, v) => { store[k] = JSON.stringify(v); },
    _getUid: () => 'uid1',
    _uidContaLocal: () => 'uid1',
    _isFbReady: () => true,
    _atualizarSeloConexao() {},
    _backupAnteriorLocalSalvar: () => true,
    showToast() {},
    _fbAtualizarStats() {},
    renderBiblioteca() {}, renderEventos() {}, atualizarBtnSalvar() {}
  };
  vm.createContext(ctx);
  vm.runInContext(
    'var _seloOkTimer=null,_estadoSyncSelo=null,_estadoConexao=null;' +
    'var _bibLastSig=null,_evLastSig=null,currentSongIndex=-1;\n' +
    trecho('const _SYNC_QUEUE_KEY', '// Debounce:') +
    '\nthis.processar=_processarFilaSync;this.ler=_syncFilaLer;', ctx);
  return { ctx, store, chamadas };
}

test('boot local vazio + nuvem cheia baixa e não sobrescreve', async () => {
  const { ctx, chamadas } = contextoSync({
    songs: [], eventos: [],
    cloud: {
      status: 'ok',
      backup: {
        musicas: [{ id: 1, name: 'Da nuvem' }],
        eventos: [{ id: 9, nome: 'Culto' }],
        anterior: null, updatedAt: 100
      }
    }
  });
  assert.equal(await ctx.processar(), true);
  eq(ctx.songs.map(m => m.name), ['Da nuvem']);
  eq(ctx.eventos.map(e => e.nome), ['Culto']);
  assert.equal(chamadas.subir, 0, 'nenhuma subida vazia');
  assert.equal(ctx.ler(), null, 'fila resolvida baixando');
});

test('local vazio + nuvem vazia resolve sem criar backup vazio', async () => {
  const { ctx, chamadas } = contextoSync({
    songs: [], eventos: [], cloud: { status: 'empty' }
  });
  assert.equal(await ctx.processar(), true);
  assert.equal(chamadas.subir, 0);
  assert.equal(ctx.ler(), null);
});

function contextoInicial({ locais, cloud, localTs, hashAtual, hashSalvo }) {
  const chamadas = { aplicar: [], agendar: [] };
  let promessa = null;
  const ctx = {
    console,
    setTimeout: fn => { promessa = fn(); return 1; },
    window: {
      _acessoConfirmadoPara: () => true,
      _fb: {
        sessaoUid: () => 'uid1',
        verificarBackup: async () => cloud
      }
    },
    _getUid: () => 'uid1',
    _syncPendente: () => false,
    _processarFilaSync() {},
    _dadosLocaisAtuais: () => locais,
    _aplicarBackupNuvemLocal: (backup, opcoes) => { chamadas.aplicar.push({ backup, opcoes }); },
    _agendarSyncBackup: opcoes => { chamadas.agendar.push(opcoes); },
    _contaRawGet: k => {
      if (k === 'map_backup_ts_v1' || k === 'map_dados_locais_ts_v1') return String(localTs || 0);
      if (k === 'map_backup_hash_v1') return hashSalvo || null;
      return null;
    },
    _hashBackupAtual: () => ({ hash: hashAtual || 'h1', eventos: locais.eventos }),
    showToast() {},
    _fbAtualizarStats() {}
  };
  vm.createContext(ctx);
  vm.runInContext(
    trecho('var _backupInicialFeito = false;', "\nwindow.addEventListener('firebase-ready'") +
    '\nthis.iniciar=_backupInicialAposAcesso;', ctx);
  return { ctx, chamadas, esperar: async () => { if (promessa) await promessa; await new Promise(r => setImmediate(r)); } };
}

test('verificação inicial decide baixar/subir/nada, sem subida incondicional', async () => {
  const cheio = { musicas: [{ id: 1, name: 'A' }], eventos: [] };
  const vazio = { musicas: [], eventos: [] };
  const nuvemCheiaOk = {
    status: 'ok',
    backup: { musicas: cheio.musicas, eventos: [], anterior: null, updatedAt: 100 }
  };

  let c = contextoInicial({ locais: vazio, cloud: nuvemCheiaOk, localTs: 999 });
  c.ctx.iniciar(); await c.esperar();
  assert.equal(c.chamadas.aplicar.length, 1, 'local vazio baixa mesmo com ts local novo');
  assert.equal(c.chamadas.agendar.length, 0);

  c = contextoInicial({ locais: vazio, cloud: { status: 'empty' } });
  c.ctx.iniciar(); await c.esperar();
  eq(c.chamadas, { aplicar: [], agendar: [] });

  c = contextoInicial({ locais: cheio, cloud: { status: 'empty' } });
  c.ctx.iniciar(); await c.esperar();
  eq(c.chamadas.agendar, [{ forcar: true }], 'primeira subida com dados');

  c = contextoInicial({
    locais: cheio, cloud: nuvemCheiaOk, localTs: 100,
    hashAtual: 'h1', hashSalvo: 'h1'
  });
  c.ctx.iniciar(); await c.esperar();
  eq(c.chamadas, { aplicar: [], agendar: [] }, 'igual: nada sobe');

  c = contextoInicial({ locais: cheio, cloud: nuvemCheiaOk, localTs: 50 });
  c.ctx.iniciar(); await c.esperar();
  assert.equal(c.chamadas.aplicar.length, 1, 'nuvem mais recente baixa');
  assert.equal(c.chamadas.aplicar[0].opcoes.guardarAnterior, true);

  c = contextoInicial({
    locais: cheio, cloud: nuvemCheiaOk, localTs: 200,
    hashAtual: 'h2', hashSalvo: 'h1'
  });
  c.ctx.iniciar(); await c.esperar();
  eq(c.chamadas.agendar, [{ forcar: true }], 'local mais recente sobe');

  const inicial = trecho('function _backupInicialAposAcesso()',
    "\nwindow.addEventListener('firebase-ready'");
  assert.doesNotMatch(inicial, /_fbBackupMusicas\(\);\s*_fbBackupEventos\(\);/);
});

test('candidato anterior escolhe o mais recente entre nuvem e aparelho', () => {
  function candidato(cloudAnterior, localAnterior) {
    const ctx = { _backupAnteriorLocalLer: () => localAnterior };
    vm.createContext(ctx);
    vm.runInContext(
      trecho('function _backupAnteriorCandidato', '\nasync function _processarFilaSync') +
      '\nthis.candidato=_backupAnteriorCandidato;', ctx);
    return ctx.candidato({ anterior: cloudAnterior });
  }
  const nuvem = { musicas: [{ id: 1 }], eventos: [], updatedAt: 100 };
  const local = { musicas: [{ id: 2 }], eventos: [], updatedAt: 200, salvoEm: 200 };
  assert.equal(candidato(nuvem, local).origem, 'aparelho');
  assert.equal(candidato({ ...nuvem, updatedAt: 300 }, local).origem, 'nuvem');
  assert.equal(candidato(null, null), null);
});

test('vizinhos: importação vazia, formalização, timestamps e UI de recuperação', () => {
  assert.match(html, /Arquivo vazio bloqueado: nada foi alterado/);
  const formalizar = trecho('async function confirmarFormalizarConta()',
    '// ── Modal Esqueci Senha');
  assert.ok(formalizar.indexOf('_musicasLocaisAntes') <
    formalizar.indexOf('registarComEmail'), 'captura antes da sessão trocar');
  assert.match(formalizar, /salvarBackupCompleto\(novoUid, _musicasLocaisAntes, _eventosLocaisAntes\)/);

  const update = trecho('function updateStorage()', 'function loadSong(id)');
  assert.match(update, /map_dados_locais_ts_v1/);
  assert.doesNotMatch(update, /map_backup_ts_v1/);
  const salvarEventos = trecho('function salvarEventos()', 'function abrirBiblioteca()');
  assert.match(salvarEventos, /map_dados_locais_ts_v1/);
  assert.doesNotMatch(salvarEventos, /map_backup_ts_v1/);

  assert.match(html, /btnAnterior\.textContent = 'Restaurar anterior'/);
  assert.match(html, /btnAnterior\.onclick = function\(\) \{ _fbRestaurarBackupAnterior\(\); \}/);
  assert.match(html, /btnProcurar\.textContent = 'Procurar neste aparelho'/);
  assert.match(html, /btnProcurar\.onclick = function\(\) \{ _abrirRecuperacaoLocal\(\); \}/);
  assert.match(html, /modal-recuperacao-local/);
  assert.match(html, /if \(recuperacao\) fechar/);
});
