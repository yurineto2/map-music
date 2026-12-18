// Painéis exclusivos ao tocar — 2026-12-15.
// Regra do Neto: tocou num botão e abriu uma aba/painel; tocou em outro
// botão, a aba anterior fecha. Tocar de novo no mesmo botão fecha o aberto.
// Causa: cada painel abria por conta própria (só o show e sala/amigos
// fechavam alguns vizinhos), então menu, sino, pads, afinador, metrônomo,
// config da cifra e modais empilhavam uns sobre os outros.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const i = html.indexOf(inicio);
  assert.ok(i > 0, 'não achei ' + inicio);
  const j = html.indexOf(fim, i);
  assert.ok(j > i, 'não achei fim de ' + inicio);
  return html.slice(i, j);
}
function el() {
  return {
    style: {},
    attrs: {},
    classList: {
      _s: new Set(),
      contains(c) { return this._s.has(c); },
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, v) {
        const novo = v === undefined ? !this._s.has(c) : !!v;
        novo ? this._s.add(c) : this._s.delete(c);
        return novo;
      },
    },
    setAttribute(k, v) { this.attrs[k] = v; },
    contains() { return false; },
    focus() {},
    remove() { this.removido = true; },
  };
}
function contexto() {
  const els = {};
  ['m-drop', 'main-menu-toggle', 'notif-panel', 'notif-btn', 'modal-sala',
   'sala-painel', 'biblioteca-overlay', 'modal-amigos', 'modal-chat-global',
   'modal-perfil', 'cal-overlay', 'chord-dictionary-overlay',
   'mapa-nota-popup', 'pads-overlay', 'tuner-panel', 'tuner-btn',
   'metro-fab-panel', 'metro-fab-btn', 'metro-toggler-chevron',
   'metro-sound-menu', 'metro-sound-trigger', 'cifra-config-panel',
   'cifra-config-btn', 'perf-repertorio-overlay', 'perf-repertorio-btn',
   'modal-stats', 'admin-painel', 'modal-historico-shows', 'album-ctx-menu',
   'ev-more-drop', 'modal-bpm-mic', 'harmonic-popup',
  ].forEach(id => { els[id] = el(); });
  const ctx = {
    console,
    document: { getElementById: id => els[id] || null, body: el(), addEventListener() {} },
    notificacoes: [],
    salvarNotifs() {}, atualizarBadge() {}, renderNotifPanel() {},
    _tunerAberto: false, _tunerAtivo: false, _metroFabOpen: false, _configCifraAberto: false,
    _tpAberto: false, notifPanelOpen: false,
    _tunerRenderUI() {}, _tunerPararMic() {}, _tunerStatus() {}, _tunerFonteRender() {},
    _tunerInstalarDeviceChange() {}, _tunerVerificarFontes() {}, _tunerFonteQuerIniciar: false,
    _tunerAtivo: false, _tunerAbrindoMic: false, _tunerIniciarMic() {}, _metroSyncUI() {}, _metroFecharMenuSom() {},
    _aplicarConfigCifra() {
      els['cifra-config-panel'].style.display = ctx._configCifraAberto ? 'block' : 'none';
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(trecho('function _fecharOutrosPaineis(exceto)', '// Painéis do show são exclusivos:'), ctx);
  vm.runInContext(trecho('function toggleMenu(e)', 'function fecharMenu(e)'), ctx);
  vm.runInContext(trecho('function toggleNotifPanel(e)', 'function fecharNotifPanel()'), ctx);
  vm.runInContext(trecho('function fecharNotifPanel()', '// Fecha o painel ao clicar fora'), ctx);
  vm.runInContext(trecho('function toggleMetroFab(forceState)', 'function metroSetCompasso'), ctx);
  vm.runInContext(trecho('function toggleTuner(forceState)', 'function _tunerRenderUI()'), ctx);
  vm.runInContext(trecho('function toggleConfigCifra()', 'function _aplicarConfigCifra()'), ctx);
  return { ctx, els };
}

test('abrir um painel fecha o anterior; mesmo botão fecha o aberto', () => {
  const { ctx, els } = contexto();
  const ev = { stopPropagation() {} };
  ctx._ev = ev;
  vm.runInContext('toggleMenu(_ev)', ctx);
  assert.ok(els['m-drop'].classList.contains('show'), 'menu abre');
  vm.runInContext('toggleNotifPanel(_ev)', ctx);
  assert.ok(els['notif-panel'].classList.contains('show'), 'sino abre');
  assert.ok(!els['m-drop'].classList.contains('show'), 'menu anterior fechou');
  vm.runInContext('toggleMetroFab()', ctx);
  assert.strictEqual(els['metro-fab-panel'].style.display, 'block', 'metrônomo abre');
  assert.ok(!els['notif-panel'].classList.contains('show'), 'sino anterior fechou');
  vm.runInContext('toggleTuner()', ctx);
  assert.ok(els['tuner-panel'].classList.contains('open'), 'afinador abre');
  assert.strictEqual(els['metro-fab-panel'].style.display, 'none', 'metrônomo anterior fechou');
  vm.runInContext('toggleConfigCifra()', ctx);
  assert.strictEqual(els['cifra-config-panel'].style.display, 'block', 'config abre');
  assert.ok(!els['tuner-panel'].classList.contains('open'), 'afinador anterior fechou');
  vm.runInContext('toggleConfigCifra()', ctx);
  assert.strictEqual(els['cifra-config-panel'].style.display, 'none', 'mesmo botão fecha');
  vm.runInContext('toggleMenu(_ev); toggleMenu(_ev)', ctx);
  assert.ok(!els['m-drop'].classList.contains('show'), 'menu: mesmo botão fecha');
});

test('helper fecha modais/painéis abertos e mantém só o exceto', () => {
  const { ctx, els } = contexto();
  els['biblioteca-overlay'].classList.add('show');
  els['modal-sala'].classList.add('show');
  els['pads-overlay'].classList.add('show');
  els['modal-perfil'].style.display = 'flex';
  els['admin-painel'].style.display = 'flex';
  let fechou = [];
  ctx.fecharBiblioteca = () => { fechou.push('biblioteca'); els['biblioteca-overlay'].classList.remove('show'); };
  ctx.fecharModal = () => { fechou.push('sala'); els['modal-sala'].classList.remove('show'); };
  ctx.fecharPads = () => { fechou.push('pads'); els['pads-overlay'].classList.remove('show'); };
  ctx.fecharModalPerfil = () => { fechou.push('perfil'); els['modal-perfil'].style.display = 'none'; };
  ctx.admNavSel = () => {};
  vm.runInContext("_fecharOutrosPaineis('chat')", ctx);
  assert.deepStrictEqual(fechou.sort(), ['biblioteca', 'pads', 'perfil', 'sala']);
  assert.strictEqual(els['admin-painel'].style.display, 'none', 'admin fechou');
  // Subpainel mantém o pai: histórico não fecha o perfil.
  els['modal-perfil'].style.display = 'flex';
  fechou = [];
  vm.runInContext("_fecharOutrosPaineis(['historico', 'perfil'])", ctx);
  assert.strictEqual(els['modal-perfil'].style.display, 'flex', 'perfil pai fica');
  assert.deepStrictEqual(fechou, []);
});

test('todos os abridores de nível superior fecham o painel anterior', () => {
  const ligacoes = [
    "if (!menu.classList.contains('show')) _fecharOutrosPaineis('menu')",
    "if (notifPanelOpen) _fecharOutrosPaineis('notif')",
    "_fecharOutrosPaineis('sala'); // abrir fecha o painel anterior",
    "_fecharOutrosPaineis('sala-painel')",
    "_fecharOutrosPaineis('biblioteca')",
    "_fecharOutrosPaineis('amigos'); // abrir fecha o painel anterior",
    "_fecharOutrosPaineis('chat')",
    "_fecharOutrosPaineis('perfil')",
    "_fecharOutrosPaineis('calendario')",
    "_fecharOutrosPaineis('pads')",
    "_fecharOutrosPaineis('stats')",
    "_fecharOutrosPaineis('admin')",
    "_fecharOutrosPaineis('repertorio')",
    "_fecharOutrosPaineis('teleprompter')",
    "window._fecharOutrosPaineis(['dicionario','mapa-nota'])",
    "window._fecharOutrosPaineis('mapa-nota')",
  ];
  ligacoes.forEach(l => assert.ok(html.includes(l), 'falta ligação: ' + l));
  // Vizinho quebrado: abrirBiblioteca chamava fecharMenu() sem argumento
  // (fecharMenu exige target e voltava sem fechar nada).
  assert.ok(!html.includes('\n  fecharMenu();\n'), 'fecharMenu() sem argumento não volta');
  // Submenus da biblioteca fecham um ao outro.
  assert.match(html, /function abrirCtxMenu[\s\S]{0,900}_fecharMenuEvento\(\)/);
  assert.match(html, /function abrirCtxMenu[\s\S]{0,1100}_fecharOutrosPaineis\(\['biblioteca', 'ctx-menu'\]\)/);
  assert.match(html, /function _evMoreToggle\(\) \{[\s\S]{0,300}fecharCtxMenu\(\)/);
});
