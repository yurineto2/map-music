'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const a = html.indexOf(inicio);
  assert.ok(a >= 0, inicio);
  const b = html.indexOf(fim, a);
  assert.ok(b > a, fim);
  return html.slice(a, b);
}

test('backup em arquivo: exporta músicas+eventos e valida importação (helper real)', () => {
  const ctx = {
    songs: [{ name: 'A', parts: [] }],
    _lsGet: () => [{ name: 'Culto', songs: [] }]
  };
  vm.createContext(ctx);
  vm.runInContext(
    trecho('// Backup em arquivo:', 'function exportData()') +
    '\nthis.montar=_backupArquivoMontar;this.validar=_backupArquivoValidar;', ctx);
  const dados = ctx.montar();
  assert.equal(dados.musicas.length, 1);
  assert.equal(dados.eventos.length, 1);
  assert.equal(ctx.validar(dados).musicas.length, 1);
  assert.equal(ctx.validar([{ name: 'Antiga' }]).eventos, null); // formato antigo
  assert.equal(ctx.validar({ musicas: 'não' }), null);
  assert.equal(ctx.validar({ musicas: [42] }), null);
  assert.equal(ctx.validar({ musicas: [], eventos: [42] }), null);
  assert.equal(ctx.validar(null), null);
  // botões ligados no painel de estatísticas e confirmação antes de substituir
  assert.match(html, /btnExportar\.onclick = function\(\) \{ exportData\(\); \}/);
  assert.match(html, /btnImportar\.onclick = function\(\) \{ importData\(\); \}/);
  assert.match(trecho('function importData()', '// ─── PADS AMBIENT'),
    /await _modalConfirmar\('Importar backup\?'/);
});

test('sincronização: edição durante a subida não perde a pendência (helper real)', async () => {
  const store = {};
  let subidas = 0;
  const ctx = {
    console, setTimeout, clearTimeout,
    songs: [{ name: 'A' }],
    navigator: { onLine: true },
    window: { _acessoConfirmadoPara: () => true, _fb: {} },
    document: {},
    _contaRawGet: k => (k in store ? store[k] : null),
    _contaRawSet: (k, v) => { store[k] = String(v); },
    _contaRawRemove: k => { delete store[k]; },
    _lsGet: (k, d) => d,
    _getUid: () => 'uid1',
    _isFbReady: () => true,
    _atualizarSeloConexao() {},
    showToast() {},
    _fbAtualizarStats() {}
  };
  ctx.window._fb.salvarBackupCompleto = async () => {
    subidas++;
    if (subidas === 1) { ctx.songs = [{ name: 'A' }, { name: 'B' }]; ctx.marcar(); } // editou enquanto subia
    return true;
  };
  vm.createContext(ctx);
  vm.runInContext(
    'var _seloOkTimer=null,_estadoSyncSelo=null,_estadoConexao=null;\n' +
    trecho('const _SYNC_QUEUE_KEY', '// Debounce:') +
    '\nthis.marcar=_marcarSyncPendente;this.processar=_processarFilaSync;this.ler=_syncFilaLer;', ctx);
  ctx.marcar();
  assert.equal(await ctx.processar(), true);
  assert.ok(ctx.ler(), 'pendência da edição nova continua na fila');
  await new Promise(r => setTimeout(r, 600)); // reagendamento de 400ms
  assert.equal(subidas, 2);
  assert.equal(ctx.ler(), null, 'segunda subida limpa a fila');
  // selo inicial sem depender de evento
  assert.match(html, /function _seloEstadoInicial\(\)/);
  assert.match(html, /navigator\.onLine === false\) \{\s*_mostrarAvisoOffline\(\)/);
});

test('tema claro/escuro: aplica, salva e sincroniza botões (helper real)', () => {
  const classes = new Set();
  const els = {};
  const salvo = {};
  const ctx = {
    document: {
      body: { classList: {
        toggle: (c, on) => { on ? classes.add(c) : classes.delete(c); },
        contains: c => classes.has(c)
      } },
      getElementById: id => els[id] || (els[id] = {
        attrs: {}, style: {}, setAttribute(k, v) { this.attrs[k] = v; }
      }),
      querySelector: () => ({ setAttribute() {} })
    },
    _lsSet: (k, v) => { salvo[k] = v; },
    _lsGet: (k, d) => d
  };
  vm.createContext(ctx);
  vm.runInContext(
    trecho('function _syncProfileThemeButtons()', '// Restaura tema salvo') +
    '\nthis.setAppTheme=setAppTheme;', ctx);
  ctx.setAppTheme('light');
  assert.ok(classes.has('theme-light'));
  assert.equal(salvo.map_pro_theme, 'light');
  assert.equal(els['perfil-theme-light'].attrs['aria-pressed'], 'true');
  ctx.setAppTheme('dark');
  assert.ok(!classes.has('theme-light'));
  assert.equal(els['perfil-theme-dark'].attrs['aria-pressed'], 'true');
  assert.doesNotMatch(html, /function toggleTheme\(/); // código morto removido
  assert.match(html, /body\.theme-light \.pads-overlay/);
});

test('metrônomo: tap recomeça após pausa/toque duplo e aceleração desliga no alvo', async () => {
  let handler = null, agora = 0;
  const ctx = {
    performance: { now: () => agora },
    document: { getElementById: id => id === 'tap-btn'
      ? { addEventListener: (ev, fn) => { if (ev === 'pointerdown') handler = fn; } }
      : { innerText: '', style: { setProperty() {} } } },
    tapTimes: [], bpm: 120, isViewer: false, _bpmRascunho: null,
    _markDirty() {}, atualizarIndicador() {}, broadcastEstado() {}
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function _metroBpmSeguro(valor)',
    '// ─── METRÔNOMO') + '\nthis.estado=()=>({bpm,tapTimes});', ctx);
  agora = 0; handler({ pointerType: 'touch' });
  agora = 500; handler({ pointerType: 'touch' });
  assert.equal(ctx.estado().bpm, 120);
  agora = 550; handler({ pointerType: 'touch' }); // toque duplo acidental: recomeça, sem BPM absurdo
  assert.equal(ctx.estado().tapTimes.length, 1);
  agora = 1050; handler({ pointerType: 'touch' });
  assert.equal(ctx.estado().bpm, 120);
  agora = 10000; handler({ pointerType: 'touch' }); // pausa longa: recomeça
  assert.equal(ctx.estado().tapTimes.length, 1);

  const ctx2 = {
    document: { getElementById: () => ({ style: {}, setAttribute() {} }) },
    metroAccelTarget: 160, metroAccelActive: true, bpm: 150
  };
  vm.createContext(ctx2);
  vm.runInContext(
    trecho('function metroAccelAdjTarget(d)', 'function metroAccelAdjStep') +
    'function _metroAccelUpdateUI(){}\nthis.adj=metroAccelAdjTarget;this.ativo=()=>metroAccelActive;', ctx2);
  ctx2.adj(-5); ctx2.adj(-5); // alvo 150 = BPM atual
  assert.equal(ctx2.ativo(), false);
  // opções de som são botões e toggles têm 44px + aria
  assert.doesNotMatch(html, /<div class="metro-sound-opt"/);
  assert.match(html, /id="metro-flash-toggle"[^>]*aria-pressed="false"[^>]*width:52px;height:44px/);
  assert.match(html, /\.metro-adj-btn\{min-height:48px/);
  assert.match(html, /\.metro-comp-btn\{min-height:48px/);
});

test('afinador: auto-avanço cancela, microfone sem duplicar, painel acessível', async () => {
  const ctx = { _tunerAutoNext: null, _tunerAutoNextCorda: 0, setTimeout, clearTimeout };
  vm.createContext(ctx);
  vm.runInContext(trecho('function _tunerCancelarAutoNext()', 'function _tunerPararMic()') +
    '\nthis.cancelar=_tunerCancelarAutoNext;this.timer=()=>_tunerAutoNext;', ctx);
  vm.runInContext('this.disparou=false;_tunerAutoNext = setTimeout(function(){disparou=true;}, 30);', ctx);
  ctx.cancelar();
  assert.equal(ctx.timer(), null);
  await new Promise(r => setTimeout(r, 50));
  assert.equal(ctx.disparou, false);
  assert.match(trecho('function _tunerPararMic()', 'var _tunerLastLoopTime'),
    /_tunerCancelarAutoNext\(\)/);
  assert.match(html, /if \(Math\.abs\(centsDiff\) > 5\) _tunerCancelarAutoNext\(\);/);
  assert.match(html, /if \(_tunerAtivo \|\| _tunerAbrindoMic\) \{ _tunerPararMic\(\); return; \}/);
  assert.match(html, /#tuner-panel \{[^}]*visibility: hidden;/s);
  assert.match(html, /\.tuner-chip \{[^}]*min-height: 48px;/s);
  assert.match(html, /return '<button type="button" class="' \+ cls \+ '" id="tstr-'/);
  assert.match(html, /id="tuner-btn"[^>]*aria-expanded="false"/);
});

test('pads: sem timbres mortos, grade-botão, conta e render protegidos', () => {
  for (const morto of ['ambient', 'synth', 'celestial', 'keys', 'drone', 'organ',
    'choir', 'brass', 'bell', 'glass', 'tape', 'pluck', 'sub'])
    assert.doesNotMatch(html, new RegExp("padTipoAtual === '" + morto + "'"), morto);
  assert.doesNotMatch(html, /pad-type-selector|pad-type-dropdown/);
  const ctx = { document: { querySelectorAll: () => [] } };
  vm.createContext(ctx);
  vm.runInContext(
    "let padTipoAtual='worship';const padNodes={};\n" +
    trecho('const _PAD_TIPOS', 'function atualizarVolumePads') +
    '\nthis.setPadType=setPadType;this.tipo=()=>padTipoAtual;', ctx);
  ctx.setPadType('organ', null); // tipo sem aba não entra
  assert.equal(ctx.tipo(), 'worship');
  assert.match(html, /return '<button type="button" class="pad '/);
  assert.match(html, /\.pads-close \{\s*width: 44px; height: 44px;/);
  assert.match(html, /async function _padsBancoDaConta\(bankId\)/);
  assert.match(html, /if\(seq!==_padsRenderSeq\|\|_padsDonoAtual\(\)!==dono\)return;/);
  assert.match(html, /localStorage\.setItem\('map_pads_vol_v1'/);
  assert.match(html, /localStorage\.setItem\('map_pads_oitava_v1'/);
});

test('ajustes/menu/Escape: teclado no menu e um painel por Escape', () => {
  const itens = html.match(/<div[^>]*class="menu-item[^"]*"[^>]*onclick=/g) || [];
  assert.ok(itens.length >= 10);
  for (const item of itens) {
    assert.match(item, /role="button"/, item);
    assert.match(item, /tabindex="0"/, item);
  }
  assert.match(html, /closest\('#m-drop \.menu-item'\)/);
  const esc = trecho('// Escape (PC/teclado)', 'var _chatGlobalAberto');
  const ordem = ['if (stats)', 'else if (hist', 'else if (bpmMic',
    'else if (pads', 'else if (_tunerAberto)', 'else if (menuSom',
    'else if (typeof _metroFabOpen', 'else if (typeof _configCifraAberto'];
  let pos = -1;
  for (const id of ordem) {
    const i = esc.indexOf(id);
    assert.ok(i > pos, id);
    pos = i;
  }
  assert.match(esc, /stopImmediatePropagation\(\)/);
  // vizinhos conferidos: fechar 44px nos painéis da etapa
  assert.match(html, /setAttribute\('aria-label', 'Fechar estatísticas'\)/);
  assert.match(html, /aria-label="Fechar histórico de shows" style="width:44px;height:44px/);
  assert.match(html, /aria-label="Fechar pesquisa de BPM"[^>]*width:44px;height:44px/);
  assert.match(html, /#perfil-pin-toggle\{width:56px;height:44px/);
});

test('handlers da etapa apontam para funções existentes', () => {
  for (const fn of ['setAppTheme', 'exportData', 'importData', 'toggleTuner',
    'toggleTunerMic', 'tunerSetInst', 'tunerSetTuning', 'tunerSetString',
    'abrirPads', 'fecharPads', 'setPadType', 'iniciarPad', 'padsOitavaStep',
    'atualizarVolumePads', 'atualizarMedidorAudio', 'toggleMetroFab',
    'togglePlay', 'adj', 'metroSetCompasso', 'metroSetSub', 'metroSetSound',
    'metroToggleFlash', 'metroToggleAccel', 'bpmMicSearch', 'fecharBpmMic',
    'toggleConfigCifra', 'fecharConfigCifra', 'abrirModalStats'])
    assert.match(html, new RegExp('function ' + fn + '\\('), fn);
});
