'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const a = html.indexOf(inicio);
  assert.ok(a >= 0, 'trecho não encontrado: ' + inicio);
  const b = html.indexOf(fim, a);
  assert.ok(b > a, 'fim não encontrado: ' + fim);
  return html.slice(a, b);
}

function contexto({ cloud, conhecidoTs, dadosTs, dirty, pendente }) {
  const chamadas = { aplicar: [], agendar: [], fila: 0, leituras: 0, toasts: [] };
  let agora = 1000000;
  const ctx = {
    console,
    Date: { now: () => agora },
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    navigator: { onLine: true },
    document: {
      visibilityState: 'visible',
      body: { classList: { contains: () => false } },
      activeElement: null,
      getElementById: id => (id === 'btn-save-vitro'
        ? { classList: { contains: c => c === 'dirty' && !!dirty } }
        : null),
      addEventListener() {}
    },
    window: {
      _acessoConfirmadoPara: () => true,
      addEventListener() {},
      _fb: {
        sessaoUid: () => 'uid1',
        verificarBackup: async () => { chamadas.leituras++; return cloud; }
      }
    },
    _getUid: () => 'uid1',
    _syncPendente: () => !!pendente,
    _processarFilaSync() { chamadas.fila++; },
    _dadosLocaisAtuais: () => ({ musicas: [{ id: 1, name: 'A' }], eventos: [] }),
    _aplicarBackupNuvemLocal: (backup, opcoes) => { chamadas.aplicar.push({ backup, opcoes }); },
    _agendarSyncBackup: opcoes => { chamadas.agendar.push(opcoes); },
    _contaRawGet: k => {
      if (k === 'map_backup_ts_v1') return String(conhecidoTs || 0);
      if (k === 'map_dados_locais_ts_v1') return String(dadosTs || 0);
      if (k === 'map_backup_hash_v1') return 'h1';
      return null;
    },
    _hashBackupAtual: () => ({ hash: 'h1', eventos: [] }),
    _mostrarAvisoSync() {},
    _ocultarAvisoSync() {},
    showToast: m => { chamadas.toasts.push(m); },
    _fbAtualizarStats() {}
  };
  vm.createContext(ctx);
  vm.runInContext(
    trecho('var _backupInicialFeito = false;', "\nwindow.addEventListener('firebase-ready'") +
    '\nthis.sincronizar=_sincronizarComNuvem;this.iniciar=_backupInicialAposAcesso;', ctx);
  return { ctx, chamadas, avancar: ms => { agora += ms; } };
}

const nuvemNova = {
  status: 'ok',
  backup: { musicas: [{ id: 1, name: 'A2' }, { id: 2, name: 'B' }], eventos: [], anterior: null, updatedAt: 500000 }
};

test('retomar busca na hora e baixa o que o outro aparelho salvou', async () => {
  // Relógio local "novo" (abriu música) não pode fingir ser mais novo
  // que a edição do outro aparelho: manda a última sincronização conhecida.
  const c = contexto({ cloud: nuvemNova, conhecidoTs: 400000, dadosTs: 900000 });
  await c.ctx.sincronizar('retomar');
  assert.equal(c.chamadas.leituras, 1);
  assert.equal(c.chamadas.aplicar.length, 1);
  assert.equal(c.chamadas.aplicar[0].opcoes.guardarAnterior, true);
  assert.equal(c.chamadas.agendar.length, 0, 'não sobe dado velho por cima');
});

test('throttle: retomar repetido não gasta cota; depois de 15s busca de novo', async () => {
  const c = contexto({ cloud: nuvemNova, conhecidoTs: 600000, dadosTs: 600000 });
  await c.ctx.sincronizar('retomar');
  await c.ctx.sincronizar('retomar');
  await c.ctx.sincronizar('periodico');
  assert.equal(c.chamadas.leituras, 1);
  c.avancar(16000);
  await c.ctx.sincronizar('periodico');
  assert.equal(c.chamadas.leituras, 2);
  assert.equal(c.chamadas.aplicar.length, 0, 'igual: nada aplica');
});

test('rascunho não salvo não é sobrescrito: aplicação fica pendente', async () => {
  const c = contexto({ cloud: nuvemNova, conhecidoTs: 400000, dadosTs: 400000, dirty: true });
  await c.ctx.sincronizar('retomar');
  assert.equal(c.chamadas.aplicar.length, 0);
});

test('edição local pendente sobe primeiro, sem leitura da nuvem', async () => {
  const c = contexto({ cloud: nuvemNova, conhecidoTs: 400000, dadosTs: 400000, pendente: true });
  await c.ctx.sincronizar('retomar');
  assert.equal(c.chamadas.fila, 1);
  assert.equal(c.chamadas.leituras, 0);
  assert.equal(c.chamadas.aplicar.length, 0);
});

test('erro recua com backoff em vez de repetir gastando cota', async () => {
  const c = contexto({ cloud: { status: 'error' }, conhecidoTs: 0, dadosTs: 0 });
  await c.ctx.sincronizar('retomar');
  c.avancar(20000);
  await c.ctx.sincronizar('retomar');
  assert.equal(c.chamadas.leituras, 1, 'backoff de 30s segura a repetição');
  c.avancar(20000);
  await c.ctx.sincronizar('retomar');
  assert.equal(c.chamadas.leituras, 2);
});

test('abertura sem espera de 3s e subida com debounce curto', () => {
  const inicial = trecho('function _backupInicialAposAcesso()',
    "\nwindow.addEventListener('firebase-ready'");
  assert.match(inicial, /_sincronizarComNuvem\('inicial'\)/);
  assert.doesNotMatch(html, /\}, 3000\);\n\}\nwindow\.addEventListener\('firebase-ready'/);
  assert.match(html, /_syncTimer = setTimeout\(_processarFilaSync, 800\)/);
  assert.match(html, /_sincronizarComNuvem\('retomar'\)/);
  assert.match(html, /_sincronizarComNuvem\('periodico'\)/);
});
