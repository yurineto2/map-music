// Play do pad por música — 2026-12-18: botão central maior/brilhante
// toca/pausa o pad da música (principal e Show), segurar abre o painel
// volume/oitava/L-R e escolher timbre/fonte (local ou sintetizado),
// tom+timbre salvos por música (salvar/editar biblioteca), trocar de
// música cruza sem duplicar, sem pad não toca errado. Flutuante saiu.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('flutuante removido; play central maior, embaixo, com nota', () => {
  assert.ok(!html.includes('btn-pad-flutuante'), 'botão flutuante removido');
  assert.ok(!html.includes('togglePadFlutuante'), 'função do flutuante removida');
  assert.ok(/\.btn-pad-play \{[^}]*width: 64px; height: 64px/.test(html), 'botão maior');
  assert.ok(/\.btn-pad-play \{[^}]*bottom: calc\(12px/.test(html), 'mais embaixo');
  assert.ok(html.includes('id="btn-pad-play"') && html.includes('id="pad-play-nota"'),
    'play com rótulo da nota');
  assert.ok(html.includes('onpointerdown="_padPlayPressInicio(event)"'),
    'segurar abre painel');
  assert.ok(html.includes('margin-top: -6.5px') && html.includes('id="pads-lr-l"'),
    'bolinha centrada e L/R preservados');
});

test('salvar/editar persistem tom+timbre; sala transmite; transpor é rascunho', () => {
  assert.ok(html.includes("padTom: _padTomValido(_padTomSaveSel)"), 'nova música salva padTom');
  assert.ok(html.includes("padTipo: _padTipoValido(_padTipoSaveSel)"), 'nova música salva padTipo');
  assert.ok(html.includes("_alvoEdit.padTom = _padTomValido(_padTomEditSel)"), 'editar salva padTom');
  assert.ok(html.includes("_alvoEdit.padTipo = _padTipoValido(_padTipoEditSel)"), 'editar salva padTipo');
  assert.ok(html.includes("id=\"editar-musica-pad-tom\"") &&
            html.includes("id=\"editar-musica-pad-tipo\""), 'seletores no editar');
  assert.ok(html.includes("id=\"_save-pad-tom\"") && html.includes("id=\"_save-pad-tipo\""),
    'seletores no salvar');
  assert.ok(html.includes('currentSongPadTom: _padTomEfetivo()'), 'host transmite tom');
  assert.ok(html.includes('currentSongPadTipo: _padTipoEfetivo()'), 'host transmite timbre');
  assert.ok(html.includes('_padTomRascunho = _PAD_TOM_NOTAS[(_padIdxAntes + dir + 12) % 12]'),
    'transpor desloca o pad como rascunho');
  assert.ok(html.includes('JSON.parse(JSON.stringify(original))'), 'duplicar clona tudo');
});

function montarSandbox() {
  const els = {
    'btn-pad-play': { classList: { _s: new Set(),
      toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
      contains(c) { return this._s.has(c); } },
      attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
    'pad-play-icone': { innerHTML: '' },
    'pad-play-nota': { textContent: '' },
    'wrap-tom': { innerHTML: '' },
    'wrap-tipo': { innerHTML: '' },
  };
  const toasts = [];
  const sandbox = {
    console, Math, setTimeout, clearTimeout,
    window: {},
    isViewer: false,
    songs: [
      { id: 1, name: 'A', padTom: 'F#', padTipo: 'shimmer', parts: [] },
      { id: 2, name: 'B', padTom: 'C', padTipo: 'local', parts: [] },
      { id: 3, name: 'C', parts: [] },
    ],
    currentSongIndex: 0,
    padNodes: {},
    padTipoAtual: 'worship',
    padsOitava: 3,
    _PAD_TIPOS: ['worship','shimmer','vocalair','analogwarm','cinematic','local'],
    document: {
      getElementById: id => els[id] || null,
      querySelector: sel => {
        const m = sel.match(/data-idx="(\d+)"/);
        return m ? { dataset: { idx: m[1] }, querySelector: () => ({ textContent: 'audio.mp3' }) } : null;
      },
      querySelectorAll: () => [],
    },
    localStorage: { getItem: () => null, setItem() {} },
    showToast: msg => toasts.push(msg),
    extrairAcordes: txt => txt.split(/\s+/).filter(Boolean),
    detectarTonalidade: () => ({ tonica: 'G', menor: false }),
    renderPads() {},
    padsOitavaChange() {},
    padsLocaisRenderizar: async () => {},
    padsLocalTocar: async el => {
      sandbox.padNodes[el.dataset.idx] = { isLocal: true };
      sandbox.atualizarBtnPad();
    },
    iniciarPad(el) {
      sandbox.padNodes[el.dataset.idx] = { el };
      sandbox.atualizarBtnPad();
    },
    pararPad(idx) {
      delete sandbox.padNodes[idx];
      sandbox.atualizarBtnPad(idx);
    },
    updateStorage() { sandbox._storageCalls = (sandbox._storageCalls || 0) + 1; },
    _markClean() {}, _markDirty() { sandbox._dirty = true; },
    _padPrefsAplicar() {}, _padVolumeEfetivo: () => 70, _padOitavaEfetiva: () => 3,
    _configBaseAtual() {
      return sandbox.currentSongIndex >= 0 ? sandbox.songs[sandbox.currentSongIndex] : null;
    },
    abrirPads() { sandbox._painelAberto = true; },
    _getAudioCtx: () => ({ currentTime: 0 }),
  };
  sandbox._els = els;
  sandbox._toasts = toasts;
  vm.createContext(sandbox);
  // setPadType real (persistência da escolha no painel)
  const iniTipo = html.indexOf('let _padTipoInterno');
  const fimTipo = html.indexOf('function atualizarVolumePads');
  vm.runInContext(html.slice(iniTipo, fimTipo), sandbox);
  // núcleo do play por música
  const ini = html.indexOf('// ── Play do pad por música');
  const fim = html.indexOf('let padsOitava = 3;');
  assert.ok(ini > 0 && fim > ini, 'núcleo do play existe');
  vm.runInContext(html.slice(ini, fim), sandbox);
  return sandbox;
}

test('comportamento: play toca no tom/timbre da música, pausa, troca cruza', async () => {
  const sb = montarSandbox();
  await sb._padPlayToggle();
  assert.ok(sb.padNodes[6], 'F# (idx 6) tocando');
  assert.strictEqual(sb.padTipoAtual, 'shimmer', 'timbre salvo da música aplicado');
  assert.ok(sb._els['btn-pad-play'].classList.contains('tocando'), 'botão em pausa');
  assert.strictEqual(sb._els['pad-play-nota'].textContent, 'F#', 'nota no botão');
  assert.ok(sb._els['pad-play-icone'].innerHTML.includes('<rect'), 'ícone duas barrinhas');

  // Trocar para música C/local tocando: cruza sem duplicar.
  sb.currentSongIndex = 1;
  sb._padPlaySincronizar();
  await new Promise(r => setTimeout(r, 10));
  assert.ok(!sb.padNodes[6] && sb.padNodes[0], 'cruzou F# -> C');
  assert.strictEqual(Object.keys(sb.padNodes).length, 1, 'sem duplicar');
  assert.strictEqual(sb.padTipoAtual, 'local', 'fonte local da música B');

  // Música sem pad: para o anterior e desliga; play avisa, não toca.
  sb.currentSongIndex = 2;
  sb._padPlaySincronizar();
  assert.strictEqual(Object.keys(sb.padNodes).length, 0, 'sem pad para tudo');
  await sb._padPlayToggle();
  assert.strictEqual(Object.keys(sb.padNodes).length, 0, 'sem pad não toca errado');
  assert.ok(sb._toasts.some(t => t.includes('sem pad')), 'avisa escolher no editar/salvar');

  // Pausa pelo play.
  sb.currentSongIndex = 0;
  await sb._padPlayToggle();
  assert.ok(sb.padNodes[6], 'tocando de novo');
  await sb._padPlayToggle();
  assert.ok(!sb.padNodes[6], 'pausou');
});

test('comportamento: segurar abre painel; timbre é rascunho até Salvar', async () => {
  const sb = montarSandbox();
  sb._padPlayPressInicio({ button: 0 });
  await new Promise(r => setTimeout(r, 500));
  assert.ok(sb._painelAberto, 'segurar abriu volume/oitava/L-R');
  sb._padPlayClique({});
  assert.strictEqual(Object.keys(sb.padNodes).length, 0, 'clique do segurar não toca');

  sb.setPadType('local');
  assert.strictEqual(sb.songs[0].padTipo, 'shimmer', 'sem Salvar, salvo não muda');
  assert.strictEqual(sb._padTipoEfetivo(), 'local', 'rascunho vale na tela');
  assert.ok(sb._dirty, 'marcou alteração pendente');

  // Visitante escolhe só no aparelho dele.
  sb.isViewer = true;
  sb.window._viewerPadTom = 'D';
  sb.window._viewerPadTipo = 'worship';
  sb.setPadType('cinematic');
  assert.strictEqual(sb.songs[0].padTipo, 'shimmer', 'visitante não altera o salvo');
  assert.strictEqual(sb._padTipoEfetivo(), 'cinematic', 'escolha do visitante vale p/ ele');
  assert.strictEqual(sb._padTomEfetivo(), 'D', 'tom vem do anfitrião');
});

test('comportamento: seletores e sugestão do tom detectado', () => {
  const sb = montarSandbox();
  assert.strictEqual(sb._padTomSugerido([{ content: 'G C D' }]), 'G', 'sugere tom detectado');
  vm.runInContext("_padTomSaveSel = 'G'", sb);
  sb._padTomSeletorRender('wrap-tom', 'save');
  assert.ok(sb._els['wrap-tom'].innerHTML.includes('Sem pad'), 'opção Sem pad');
  assert.ok(/pad-tom-chip sel"[\s\S]*?onclick="_padTomEscolher\('save','G'\)"/.test(
    sb._els['wrap-tom'].innerHTML), 'G selecionado em verde');
  vm.runInContext("_padTipoEditSel = 'local'", sb);
  sb._padTipoSeletorRender('wrap-tipo', 'edit');
  assert.ok(/pad-tom-chip sel"[\s\S]*?onclick="_padTipoEscolher\('edit','local'\)"/.test(
    sb._els['wrap-tipo'].innerHTML), 'Pad Local selecionado');
  sb._padTomEscolher('edit', 'A#');
  assert.strictEqual(vm.runInContext('_padTomEditSel', sb), 'A#');
  sb._padTomEscolher('edit', 'X');
  assert.strictEqual(vm.runInContext('_padTomEditSel', sb), '', 'nota inválida vira sem pad');
});

test('comportamento: transpor +/- desloca o pad; capo não muda o pad', async () => {
  const sb = montarSandbox();
  // Transpor de verdade (função real) com a música A em F#.
  const area = { value: 'F# B C#', style: {}, scrollHeight: 40 };
  const transVal = { innerText: '0' };
  const capoSel = { value: '0' };
  sb.isViewer = false;
  sb._emModoShow = () => false;
  sb._markDirty = () => {};
  sb._transposicaoRascunho = null; sb._tomOriginalRascunho = null;
  sb._transposicaoEfetiva = () => sb._transposicaoRascunho || 0;
  sb._transposicaoValida = v => Math.round(Number(v) || 0);
  sb._tomOriginalEfetivo = () => 'F#';
  sb._tomOriginalSincronizarBadge = () => {};
  sb.broadcastEstado = () => {};
  sb.atualizarIndicador = () => {};
  sb._cifraEspelhoSincronizar = () => {};
  sb.ehAcorde = () => true;
  sb._capoTransporAcorde = (tk, delta) => tk + '(' + delta + ')';
  sb.document = {
    getElementById: id => id === 'trans-val' ? transVal
      : id === 'editor-capo-select' ? capoSel
      : (sb._els[id] || null),
    querySelector: sel => {
      const m = sel.match(/data-idx="(\d+)"/);
      return m ? { dataset: { idx: m[1] },
        querySelector: () => ({ textContent: 'audio.mp3' }) } : null;
    },
    querySelectorAll: sel => sel.includes('chord-area') ? [area] : [],
  };
  const iniTransp = html.indexOf('function transposeAll(dir)');
  const fimTransp = html.indexOf('// ─── LAYOUT DAS SEÇÕES');
  vm.runInContext(html.slice(iniTransp, fimTransp), sb);
  const iniCapo = html.indexOf('function _capoSalvoAtual()');
  const fimCapo = html.indexOf('function transposeAll(dir)');
  vm.runInContext('var _capoRascunho = null;', sb);
  vm.runInContext(html.slice(iniCapo, fimCapo), sb);

  await sb._padPlayToggle(); // F# tocando
  assert.ok(sb.padNodes[6]);
  sb.transposeAll(1); // F# -> G, tocando cruza junto
  await new Promise(r => setTimeout(r, 10));
  assert.strictEqual(vm.runInContext('_padTomRascunho', sb), 'G', 'pad +1 rascunho');
  assert.ok(sb.padNodes[7] && !sb.padNodes[6], 'pad tocando cruzou para G');
  assert.strictEqual(sb.songs[0].padTom, 'F#', 'salvo só muda ao Salvar');
  sb.transposeAll(-2); // G -> F
  await new Promise(r => setTimeout(r, 10));
  assert.strictEqual(vm.runInContext('_padTomRascunho', sb), 'F', 'pad -2 rascunho');
  assert.ok(sb.padNodes[5] && !sb.padNodes[7], 'pad tocando cruzou para F');

  // Capo: casas mudam a digitação, tom que soa (e o pad) continua.
  capoSel.value = '2';
  sb._capoEditorMudou();
  assert.strictEqual(vm.runInContext('_padTomRascunho', sb), 'F', 'capo 2 não muda o pad');
  assert.ok(sb.padNodes[5], 'pad continua em F com capo');
  capoSel.value = '5';
  sb._capoEditorMudou();
  assert.strictEqual(vm.runInContext('_padTomEfetivo()', sb), 'F', 'capo 5 não muda o pad');
  capoSel.value = '0';
  sb._capoEditorMudou();
  assert.strictEqual(vm.runInContext('_padTomEfetivo()', sb), 'F', 'sem capo, pad igual');
});
