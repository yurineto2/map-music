// Regressão 2026-12-17: o menuzinho do álbum não sumia ao tocar numa
// opção e "Editar" misturava dados da música com as seções (saía da
// biblioteca). Agora são duas ações separadas e o menu fecha sempre.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const i = html.indexOf(inicio);
  const j = html.indexOf(fim, i);
  assert.ok(i >= 0 && j > i, inicio + ' não encontrado');
  return html.slice(i, j);
}

function elemento(id) {
  const classes = new Set();
  return {
    id, style: {}, dataset: {}, attrs: {}, innerText: '', textContent: '', value: '',
    offsetWidth: 190, offsetHeight: 320,
    classList: {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle: (c, force) => { if (force) classes.add(c); else classes.delete(c); },
    },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k]; },
    getBoundingClientRect() { return { top: 100, bottom: 140, right: 360, left: 320 }; },
    contains() { return false; },
    focus() { this.focado = true; },
    closest() { return null; },
  };
}

function montarMenu() {
  const ids = ['album-ctx-menu', 'ctx-fav-label', 'ctx-fav', 'ctx-editar-musica',
    'ctx-editar-secoes', 'ctx-duplicar', 'ctx-deletar', 'ctx-show', 'ctx-remover',
    'ctx-abrir', 'ctx-compartilhar', 'ev-more-drop'];
  const els = {};
  ids.forEach(id => { els[id] = elemento(id); });
  const ouvintes = {};
  const chamadas = [];
  const ctx = {
    console, Date,
    songs: [{ id: 7, name: 'Música', favorite: false }],
    eventoAbertoId: 99,
    window: { innerWidth: 390, innerHeight: 844 },
    document: {
      getElementById: id => els[id] || null,
      addEventListener: (tipo, fn) => { (ouvintes[tipo] = ouvintes[tipo] || []).push(fn); },
    },
    _fecharMenuEvento: () => chamadas.push('fechar-menu-evento'),
    _fecharOutrosPaineis: manter => chamadas.push('outros:' + manter.join(',')),
    loadSongBiblioteca: id => chamadas.push('secoes:' + id),
    abrirEditarMusica: id => chamadas.push('musica:' + id),
    fecharBiblioteca: () => chamadas.push('FECHOU-BIBLIOTECA'),
    loadSong: id => chamadas.push('loadSong:' + id),
    favoritarBiblioteca: id => chamadas.push('fav:' + id),
    duplicarMusica: id => chamadas.push('duplicar:' + id),
    compartilharMusica: id => chamadas.push('compartilhar:' + id),
    deleteSongBiblioteca: id => chamadas.push('excluir:' + id),
    removerDoEvento: id => chamadas.push('remover:' + id),
    ativarShowEvento: (ev, id) => chamadas.push('show:' + ev + ':' + id),
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('// ─── MENU DE CONTEXTO DOS ÁLBUNS', 'function duplicarMusica'), ctx);

  function gatilho(sid, modo) {
    const btn = elemento('btn-' + sid + '-' + modo);
    btn.dataset = { sid: String(sid), modo };
    btn.closest = sel => sel === '.album-menu-btn' ? btn : null;
    return btn;
  }
  function abrir(sid, modo) {
    const btn = gatilho(sid, modo);
    ctx.abrirCtxMenu({ stopPropagation() {}, currentTarget: btn }, sid, modo);
    return btn;
  }
  return { ctx, els, ouvintes, chamadas, abrir, gatilho };
}

test('Editar música fecha o menu e fica na biblioteca (não carrega nem sai)', () => {
  const { ctx, els, chamadas, abrir } = montarMenu();
  abrir(7, 'biblioteca');
  assert.ok(els['album-ctx-menu'].classList.contains('show'));
  assert.strictEqual(els['ctx-editar-musica'].style.display, 'flex');
  assert.strictEqual(els['ctx-editar-secoes'].style.display, 'flex');

  ctx.ctxAcao('editar-musica');
  assert.ok(!els['album-ctx-menu'].classList.contains('show'), 'menu sumiu');
  assert.strictEqual(els['album-ctx-menu'].style.pointerEvents, 'none');
  assert.strictEqual(els['album-ctx-menu'].attrs['aria-hidden'], 'true');
  assert.ok(chamadas.includes('musica:7'));
  assert.ok(!chamadas.includes('FECHOU-BIBLIOTECA'), 'não saiu da biblioteca');
  assert.ok(!chamadas.some(c => c.startsWith('secoes:') || c.startsWith('loadSong:')));
});

test('Editar seções fecha o menu e vai para as seções', () => {
  const { ctx, els, chamadas, abrir } = montarMenu();
  abrir(7, 'evento');
  assert.strictEqual(els['ctx-editar-musica'].style.display, 'flex', 'evento também edita dados');
  assert.strictEqual(els['ctx-remover'].style.display, 'flex', 'remover do evento preservado');
  ctx.ctxAcao('editar-secoes');
  assert.ok(!els['album-ctx-menu'].classList.contains('show'));
  assert.ok(chamadas.includes('secoes:7'));
  assert.ok(!chamadas.includes('musica:7'));
});

test('toda ação fecha o menu; mesmo ··· alterna; fora e Escape fecham', () => {
  const { ctx, els, ouvintes, chamadas, abrir } = montarMenu();
  for (const acao of ['fav', 'duplicar', 'compartilhar', 'deletar', 'abrir']) {
    abrir(7, 'biblioteca');
    ctx.ctxAcao(acao);
    assert.ok(!els['album-ctx-menu'].classList.contains('show'), acao + ' fechou o menu');
  }
  assert.ok(chamadas.includes('fav:7') && chamadas.includes('excluir:7'));

  // Mesmo gatilho: segundo toque fecha em vez de reabrir.
  const btn = abrir(7, 'biblioteca');
  ctx.abrirCtxMenu({ stopPropagation() {}, currentTarget: btn }, 7, 'biblioteca');
  assert.ok(!els['album-ctx-menu'].classList.contains('show'), 'toggle fechou');
  assert.strictEqual(btn.attrs['aria-expanded'], 'false');

  // Toque fora fecha já no pointerdown, sem bloquear a aba de baixo.
  abrir(7, 'biblioteca');
  let parou = false;
  ouvintes.pointerdown[0]({
    target: { closest: () => null },
    preventDefault() {}, stopPropagation() { parou = true; },
  });
  assert.ok(!els['album-ctx-menu'].classList.contains('show'), 'fora fechou');
  assert.strictEqual(parou, false, 'ação de baixo continua (trocar aba)');

  // Escape fecha só o menu e devolve o foco ao ···.
  const btn2 = abrir(7, 'biblioteca');
  let impedido = false;
  ouvintes.keydown[0]({
    key: 'Escape',
    preventDefault() { impedido = true; },
    stopImmediatePropagation() {},
  });
  assert.ok(!els['album-ctx-menu'].classList.contains('show'), 'Escape fechou');
  assert.ok(impedido && btn2.focado, 'foco voltou ao gatilho');
});

test('clique fantasma no mesmo card é engolido; outro card não', () => {
  const { ctx, ouvintes, abrir } = montarMenu();
  abrir(7, 'biblioteca');
  ctx.ctxAcao('editar-musica');

  function cliqueCard(id) {
    let engolido = false;
    const card = { dataset: { id: String(id) } };
    ouvintes.click[0]({
      target: { closest: sel => sel === '.album-card' ? card : {} },
      preventDefault() { engolido = true; },
      stopPropagation() {},
    });
    return engolido;
  }
  assert.strictEqual(cliqueCard(8), false, 'outro card passa');
  assert.strictEqual(cliqueCard(7), true, 'fantasma do mesmo card não reabre');
});

test('salvar/cancelar dados continua na biblioteca/evento e preserva rascunho', () => {
  const fonte = trecho('// ── EDITAR MÚSICA ──', '// ── EDITAR EVENTO ──');
  const els = {};
  ['editar-musica-nome', 'editar-musica-bpm', 'editar-musica-artista',
   'modal-editar-musica', 'bpm-display', 'dc-bpm', 'biblioteca-search',
   'editar-musica-pad-hint', 'editar-musica-tom', 'editar-musica-contexto-hint',
   'editar-musica-pad-volume', 'editar-musica-pad-oitava',
   'editar-musica-compasso', 'editar-musica-subdivisao']
    .forEach(id => { els[id] = elemento(id); });
  els['biblioteca-search'].value = '';
  const chamadas = [];
  const ctx = {
    console, setTimeout: fn => { fn(); return 0; },
    songs: [{ id: 7, name: 'Antiga', artista: 'Alguém', bpm: 70, tags: ['Adoração'] }],
    currentSongIndex: 0, bpm: 90, _bpmRascunho: 90, _tagsSelecionadas: [],
    eventoAbertoId: 99,
    document: { getElementById: id => els[id] || null },
    fecharCtxMenu: () => chamadas.push('menu-fechado'),
    _tagEditorRender: () => {},
    // Pad por música (2026-12-18): seletores no mesmo modal.
    _padTomValido: v => v || '', _padTipoValido: v => v || '',
    _padTomSugerido: () => 'G',
    _padTomSeletorRender: () => {}, _padTipoSeletorRender: () => {},
    _padPlaySincronizar: () => {}, padTipoAtual: 'worship',
    _padTomEditSel: '', _padTipoEditSel: '', _tomEditSel: '', _editarEventoId: null,
    _contextoEventoId: null, _padVolumeRascunho: null, _padOitavaRascunho: null,
    _metroCompassoRascunho: null, _metroSubRascunho: null,
    _eventoPorId: () => null, _musicaComAjusteEvento: x => x,
    _tomAtualDeConfig: () => 'G', _tomSeletorRender: () => {},
    _tomDeslocar: x => x, _transposicaoSalva: () => 0,
    _padVolumeValido: v => (v === '' || v == null ? null : Number(v)),
    _padOitavaValida: v => Number(v) || null, _padPrefGlobal: () => null,
    _metroCompassoValido: v => v || '', _metroSubValida: v => Number(v) || 0,
    _padPrefsAplicar: () => {}, _padVolumeEfetivo: () => 70,
    _padOitavaEfetiva: () => 3, _metroSyncUI: () => {},
    metroBeatsPerBar: 4, metroBeatUnit: 4, metroSubdivision: 1,
    updateStorage: () => chamadas.push('storage'),
    atualizarIndicador: () => chamadas.push('cabecalho'),
    _fbBackupMusicas: () => chamadas.push('backup'),
    showToast: () => {},
    _bibRenderTagBar: () => {},
    renderEventoDetalhe: () => chamadas.push('render-evento'),
    renderBibAtivo: () => chamadas.push('render-biblioteca'),
    fecharBiblioteca: () => { throw new Error('saiu da biblioteca'); },
    loadSong: () => { throw new Error('carregou a música'); },
  };
  vm.createContext(ctx);
  vm.runInContext(fonte, ctx);

  ctx.abrirEditarMusica(7);
  assert.ok(els['modal-editar-musica'].classList.contains('show'));
  els['editar-musica-nome'].value = 'Nova';
  els['editar-musica-artista'].value = ''; // limpar artista limpa de verdade
  els['editar-musica-bpm'].value = '80';
  ctx._tagsSelecionadas = ['Celebração'];
  ctx.salvarEditarMusica();

  assert.strictEqual(ctx.songs[0].name, 'Nova');
  assert.strictEqual(ctx.songs[0].artista, '');
  assert.strictEqual(ctx.songs[0].bpm, 80, 'BPM dos dados salvo');
  assert.deepStrictEqual([...ctx.songs[0].tags], ['Celebração']);
  // BPM do formulário salvo é a escolha final (2026-12-20): o
  // metrônomo acompanha e o rascunho anterior não volta por cima.
  assert.strictEqual(ctx.bpm, 80, 'metrônomo acompanha o BPM salvo');
  assert.strictEqual(ctx._bpmRascunho, null);
  assert.ok(!els['modal-editar-musica'].classList.contains('show'));
  assert.ok(chamadas.includes('render-evento'), 'continuou no evento');
  assert.ok(!chamadas.includes('render-biblioteca'));

  // Cancelar também não navega.
  ctx.abrirEditarMusica(7);
  ctx.fecharEditarMusica();
  assert.ok(!els['modal-editar-musica'].classList.contains('show'));
});

test('trocar aba/painel fecha o menu e rótulos estão separados', () => {
  for (const fn of ['mostrarBibMain', 'bibTab', 'abrirEventoDetalhe', 'voltarEventos']) {
    const corpo = trecho('function ' + fn + '(', '\n}\n');
    assert.match(corpo, /fecharCtxMenu\(\)/, fn + ' fecha o menu');
  }
  assert.match(html, /id="ctx-editar-musica" onclick="ctxAcao\('editar-musica'\)"/);
  assert.match(html, /id="ctx-editar-secoes" onclick="ctxAcao\('editar-secoes'\)"/);
  assert.match(html, />Editar música<\/span>/);
  assert.match(html, />Editar seções<\/span>/);
  assert.doesNotMatch(html, /ctxAcao\('editar'\)/);
  assert.match(html, /\.album-ctx-menu \{[^}]*visibility: hidden;/);
});
