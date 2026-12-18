'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function carregar() {
  const ini = html.indexOf('// ─── CAMPO HARMONICO ─');
  const fim = html.indexOf('// ─── FONTE POR MÚSICA (MODO SHOW) ─', ini);
  assert.ok(ini > 0 && fim > ini, 'bloco do campo harmônico encontrado');
  const iniEh = html.indexOf('function ehAcorde(tk)');
  const fimEh = html.indexOf('function escapeHtml(', iniEh);
  const iniOn = html.indexOf('var _cifraBroadcastTimer');
  const fimOn = html.indexOf('// ─── TRANSPOSIÇÃO ─', iniOn);
  assert.ok(iniEh > 0 && iniOn > 0, 'ehAcorde e onChordInput encontrados');

  const timers = [];
  const popup = {
    classes: new Set(), style: {}, offsetHeight: 190, offsetWidth: 320,
    classList: {
      add: (c) => popup.classes.add(c),
      remove: (c) => popup.classes.delete(c),
      contains: (c) => popup.classes.has(c),
    },
    contains: () => false,
  };
  const grid = { innerHTML: '' };
  const gridInv = { innerHTML: '' };
  const ouvintes = {};
  const label = { innerText: '' };
  const estado = { dirty: 0, broadcast: 0, areas: [], ouvintes };
  const ctx = {
    console,
    notesArr: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
    isViewer: false,
    currentSongIndex: 3,
    setTimeout: (fn, atraso) => { if (atraso === 250) return 999; timers.push(fn); return timers.length; },
    clearTimeout: () => {},
    requestAnimationFrame: (fn) => fn(),
    _markDirty: () => { estado.dirty++; },
    broadcastEstado: () => { estado.broadcast++; },
    window: {
      innerHeight: 800, innerWidth: 400, visualViewport: null,
      addEventListener: () => {},
    },
    document: {
      body: { classList: { contains: () => false } },
      activeElement: null,
      getElementById: (id) => ({ 'harmonic-popup': popup, 'hp-grid': grid, 'hp-grid-inv': gridInv, 'hp-key-label': label }[id] || null),
      querySelectorAll: () => estado.areas,
      addEventListener: (tipo, fn) => { (ouvintes[tipo] = ouvintes[tipo] || []).push(fn); },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(html.slice(iniEh, fimEh), ctx);
  vm.runInContext(html.slice(ini, fim), ctx);
  vm.runInContext(html.slice(iniOn, fimOn), ctx);
  return { ctx, timers, popup, grid, label, estado };
}

function textarea(ctx, estado, valor, cursor) {
  const ta = {
    value: valor, selectionStart: cursor, selectionEnd: cursor,
    style: {}, scrollHeight: 60, isConnected: true,
    classList: { contains: (c) => c === 'chord-area' },
    closest: () => ({ getBoundingClientRect: () => ({ top: 400, bottom: 460, left: 20 }) }),
    focus() { ctx.document.activeElement = ta; },
    setSelectionRange(a, b) { ta.selectionStart = a; ta.selectionEnd = b; },
  };
  estado.areas = [ta];
  ctx.document.activeElement = ta;
  return ta;
}

test('extrai acordes com separadores, bemóis, dim/m7b5 e minúscula', () => {
  const { ctx } = carregar();
  assert.deepEqual([...ctx.extrairAcordes('C|G Am-F')], ['C', 'G', 'Am', 'F']);
  assert.deepEqual([...ctx.extrairAcordes('Bb Eb Bbm7b5 Bdim am')], ['A#', 'D#', 'A#dim', 'Bdim', 'Am']);
  assert.deepEqual([...ctx.extrairAcordes('F#m7(11)/C# C/E')], ['F#m', 'C']);
  // menor puro é acorde (antes Am/Dm/Em eram rejeitados)
  assert.equal(ctx.ehAcorde('Am'), true);
  assert.equal(ctx.ehAcorde('F#m'), true);
});

test('tom com bemol tem grafia correta: Bb, não A#', () => {
  const { ctx } = carregar();
  const tom = ctx.detectarTonalidade(ctx.extrairAcordes('Bb Eb F Gm Bb'));
  assert.equal(tom.rotulo, 'Bb');
  const campo = ctx.gerarCampoHarmonico(tom.tonica, tom.menor).map((c) => c.nome);
  assert.deepEqual([...campo], ['Bb', 'Cm', 'Dm', 'Eb', 'F', 'Gm', 'Am7b5']);
});

test('menor com dominante maior do louvor: Am F G E é Am', () => {
  const { ctx } = carregar();
  const tom = ctx.detectarTonalidade(ctx.extrairAcordes('Am F G E Am'));
  assert.equal(tom.rotulo, 'Am');
  const campo = ctx.gerarCampoHarmonico(tom.tonica, tom.menor).map((c) => c.nome);
  assert.deepEqual([...campo], ['Am', 'Bm7b5', 'C', 'Dm', 'E', 'F', 'G']);
});

test('sem confiança mínima não sugere', () => {
  const { ctx } = carregar();
  assert.equal(ctx.detectarTonalidade(ctx.extrairAcordes('C F# Bb E')), null);
  assert.equal(ctx.detectarTonalidade(['C']), null);
});

test('só sugere com acorde completo; fechar no X silencia na seção', () => {
  const { ctx, timers, popup, estado } = carregar();
  // digitando F# a caminho de F#m: nenhum popup agendado
  const ta = textarea(ctx, estado, 'C F#', 4);
  ctx.onChordInput(ta);
  assert.equal(timers.length, 0, 'nota incompleta não agenda popup');
  // acorde completo com espaço: agenda e abre
  ta.value = 'C G '; ta.selectionStart = ta.selectionEnd = 4;
  ctx.onChordInput(ta);
  assert.equal(timers.length, 1);
  timers.shift()();
  assert.ok(popup.classes.has('visible'), 'popup abriu');
  // X fecha e silencia: digitar de novo não reabre
  ctx.fecharHarmonic(true);
  assert.ok(!popup.classes.has('visible'));
  ta.value = 'C G Am '; ta.selectionStart = ta.selectionEnd = 7;
  ctx.onChordInput(ta);
  assert.equal(timers.length, 0, 'silêncio do X respeitado');
});

test('debounce antigo não abre depois de fechar/trocar de seção', () => {
  const { ctx, timers, popup, estado } = carregar();
  const ta = textarea(ctx, estado, 'C G ', 4);
  ctx.onChordInput(ta);
  ctx.fecharHarmonic();
  timers.shift()();
  assert.ok(!popup.classes.has('visible'), 'timer invalidado não abre');
});

test('inserir não parte acorde, marca salvar e atualiza sugestões', () => {
  const { ctx, timers, grid, estado } = carregar();
  const ta = textarea(ctx, estado, 'C G ', 4);
  ctx.onChordInput(ta);
  timers.shift()();
  assert.match(grid.innerHTML, /<button type="button" class="hp-chord/);
  assert.match(grid.innerHTML, /aria-label="Inserir acorde/);
  // cursor no meio de "Am" existente
  ta.value = 'C Am G'; ta.selectionStart = ta.selectionEnd = 3;
  ctx.inserirAcorde('F', { stopPropagation() {} });
  assert.equal(ta.value, 'C · Am · F · G');
  assert.equal(estado.dirty, 3, 'digitar e inserir marcam alteração para salvar');
});

test('popup acessível, alvos grandes e tema claro legível; sem código morto', () => {
  assert.match(html, /role="dialog" aria-label="Sugestões do campo harmônico"/);
  assert.match(html, /class="hp-close" aria-label="Fechar sugestões" onclick="fecharHarmonic\(true\)"/);
  assert.match(html, /\.hp-close \{[\s\S]*?width: 44px; height: 44px;/);
  assert.match(html, /\.hp-chord \{[\s\S]*?min-height: 52px;/);
  assert.match(html, /body\.theme-light \.hp-chord-name \{ color: #1A1A1E !important; \}/);
  assert.doesNotMatch(html, /CAMPOS_SET/);
  assert.doesNotMatch(html, /classList\.contains\('show'\)\) return;\n  if \(e\.target\.closest\('#harmonic-popup/);
});

test('inversões da tônica e do campo, maior e menor', () => {
  const { ctx } = carregar();
  assert.deepEqual([...ctx.gerarInversoes('C', false).map((c) => c.nome)],
    ['C/E', 'C/G', 'Am/G', 'F/G']);
  assert.deepEqual([...ctx.gerarInversoes('A', true).map((c) => c.nome)],
    ['Am/C', 'Am/E', 'F/A', 'Dm/A']);
  // grafia com bemol também nas inversões: Bb/D, Bb/F, Gm/F, Eb/F
  assert.deepEqual([...ctx.gerarInversoes('A#', false).map((c) => c.nome)],
    ['Bb/D', 'Bb/F', 'Gm/F', 'Eb/F']);
  assert.match(html, /<span class="hp-rotulo">Inversões<\/span>/);
});

test('toque na sugestão insere a nota sem fechar; clique duplicado não repete', () => {
  const { ctx, timers, popup, grid, estado } = carregar();
  const ta = textarea(ctx, estado, 'Am F G ', 7);
  ctx.onChordInput(ta);
  timers.shift()();
  assert.ok(popup.classes.has('visible'), 'popup abriu com Am F G');
  assert.match(grid.innerHTML, /onpointerdown="_harmonicToqueInicio\('C', event\)"/);
  // foco indo para o botão da sugestão não fecha nem apaga a seção ativa
  const botao = { closest: (sel) => (sel === '#harmonic-popup' ? {} : null),
    classList: { contains: () => false } };
  estado.ouvintes.focusin.forEach((fn) => fn({ target: botao }));
  assert.ok(popup.classes.has('visible'), 'focusin no popup não fecha');
  // toque curto na tônica C insere na escrita
  let preveniu = false;
  ctx._harmonicToqueInicio('C', { type: 'pointerdown',
    preventDefault() { preveniu = true; }, stopPropagation() {} });
  ctx._harmonicToqueFim('C', { type: 'pointerup', preventDefault() {}, stopPropagation() {} });
  assert.equal(preveniu, true, 'pointerdown mantém foco/teclado');
  assert.equal(ta.value, 'Am · F · G · C');
  assert.ok(estado.dirty >= 1, 'Salvar acende');
  assert.ok(popup.classes.has('visible'), 'popup continua aberto');
  // o clique do mesmo toque não insere de novo
  ctx.inserirAcorde('C', { type: 'click', preventDefault() {}, stopPropagation() {} });
  assert.equal(ta.value, 'Am · F · G · C');
  // sugestões atualizam após inserir
  while (timers.length) timers.shift()();
  assert.ok(popup.classes.has('visible'), 'popup atualizado continua aberto');
  // inversão pelo toque curto também insere
  ctx._harmonicToqueInicio('Am/C', { type: 'pointerdown', preventDefault() {}, stopPropagation() {} });
  ctx._harmonicToqueFim('Am/C', { type: 'pointerup', preventDefault() {}, stopPropagation() {} });
  assert.equal(ta.value, 'Am · F · G · C · Am/C');
  assert.ok(estado.dirty >= 2);
});

test('segurar na sugestão abre a abazinha do mapa sem inserir nem trocar de tela', () => {
  const { ctx, timers, estado } = carregar();
  const ta = textarea(ctx, estado, 'Am F G ', 7);
  ctx.onChordInput(ta);
  timers.shift()();
  let mapa = null;
  ctx.window.abrirMapaNota = (nome) => { mapa = nome; };
  ctx._harmonicToqueInicio('C', { type: 'pointerdown', preventDefault() {}, stopPropagation() {} });
  timers.shift()(); // ~450ms segurando
  assert.equal(mapa, 'C', 'mapa daquela nota abriu');
  ctx._harmonicToqueFim('C', { type: 'pointerup', preventDefault() {}, stopPropagation() {} });
  assert.equal(ta.value, 'Am · F · G · ', 'segurar não insere');
  // nota sob o cursor na cifra
  ta.value = 'Am F G C/E'; ta.selectionStart = ta.selectionEnd = 9;
  assert.equal(ctx._acordeNoCursor(ta), 'C/E');
  ta.selectionStart = ta.selectionEnd = 1;
  assert.equal(ctx._acordeNoCursor(ta), 'Am');
  // abazinha pequena sobre a tela atual: sem ir para a aba do dicionário,
  // xizinho fecha só ela, arrastar passa as posições
  assert.match(html, /id="mapa-nota-popup"/);
  assert.match(html, /window\.abrirMapaNota=function/);
  assert.match(html, /window\.fecharMapaNota=function/);
  assert.match(html, /onclick="fecharMapaNota\(\)"/);
  assert.match(html, /_mapaSwipe\(document\.getElementById\('mapa-nota-popup'\)\)/);
  assert.match(html, /mapChordGalleryMove\(dx<0\?1:-1\)/);
  assert.doesNotMatch(html, /mapa-solo|abrirMapaAcordeDicionario/);
  const abrir = html.slice(html.indexOf('window.abrirMapaNota=function'));
  assert.doesNotMatch(abrir.slice(0, 400), /abrirDicionarioAcordes|_lockScroll/,
    'abrir o mapa não troca de tela nem trava a rolagem');
});

test('fechar a abazinha restaura edição: seção, foco, cursor, harmônico e rolagem', () => {
  const { ctx, timers, popup, estado } = carregar();
  const ta = textarea(ctx, estado, 'Am F G ', 7);
  ta.tagName = 'TEXTAREA'; ta.isConnected = true;
  ctx.onChordInput(ta);
  timers.shift()();
  assert.ok(popup.classes.has('visible'), 'harmônico aberto editando');
  // segurar a sugestão F captura o estado antes de abrir a abazinha
  let mapa = null;
  ctx.window.abrirMapaNota = (nome, est) => { mapa = { nome, est }; };
  ctx._harmonicToqueInicio('F', { type: 'pointerdown', preventDefault() {}, stopPropagation() {} });
  timers.shift()(); // ~450ms segurando
  assert.equal(mapa.nome, 'F');
  assert.equal(mapa.est.el, ta, 'seção em edição capturada');
  assert.equal(mapa.est.ini, 13, 'cursor capturado');
  assert.equal(mapa.est.harmonicVisivel, true, 'harmônico capturado');
  // efeitos colaterais de abrir/fechar: blur, cursor perdido, harmônico fechado
  ctx.document.activeElement = null;
  ta.selectionStart = ta.selectionEnd = 0;
  ctx.fecharHarmonic();
  assert.ok(!popup.classes.has('visible'));
  // fechar a abazinha restaura exatamente a ação anterior, sem mexer no texto
  ctx.window._estadoEdicaoRestaurar(mapa.est);
  assert.equal(ctx.document.activeElement, ta, 'foco/teclado de volta na seção');
  assert.equal(ta.selectionStart, 13, 'cursor de volta');
  assert.equal(ta.selectionEnd, 13);
  assert.equal(ta.value, 'Am · F · G · ', 'texto intacto');
  assert.ok(popup.classes.has('visible'), 'popup harmônico de volta');
  // tocar dentro da abazinha (X/botões) não fecha o harmônico nem dá blur
  const xizinho = { closest: (sel) => (sel.includes('#mapa-nota-popup') ? {} : null),
    classList: { contains: () => false } };
  estado.ouvintes.focusin.forEach((fn) => fn({ target: xizinho }));
  estado.ouvintes.click.forEach((fn) => fn({ target: xizinho }));
  assert.ok(popup.classes.has('visible'), 'abazinha não derruba o harmônico');
  // no show não há edição: restaurar não foca nem abre teclado
  const estadoShow = { ...mapa.est, show: true };
  ctx.document.activeElement = null;
  ctx.fecharHarmonic();
  ctx.window._estadoEdicaoRestaurar(estadoShow);
  assert.equal(ctx.document.activeElement, null, 'show só restaura rolagem');
  assert.ok(!popup.classes.has('visible'), 'show sem popup harmônico');
  // fiação real: fechar restaura, abrir o dicionário não, nota escrita captura antes do blur
  assert.match(html, /window\.fecharMapaNota=function\(semRestaurar\)/);
  assert.match(html, /window\._estadoEdicaoRestaurar\(estado\)/);
  assert.match(html, /window\.fecharMapaNota\(true\);mode='acordes'/);
  assert.match(html, /estado: \(typeof _estadoEdicaoCapturar === 'function' \? _estadoEdicaoCapturar\(\) : null\)/);
  assert.match(html, /abrirMapaAcorde\(seg\.nome, seg\.estado\)/);
});

test('sugestão no fim não deixa pontinho nem espaço; no meio não cola notas', () => {
  const { ctx, timers, estado } = carregar();
  const ta = textarea(ctx, estado, 'C G ', 4);
  ctx.onChordInput(ta); timers.shift()(); // popup aberto define a seção ativa
  ctx.inserirAcorde('Am', { stopPropagation() {} });
  assert.equal(ta.value, 'C · G · Am', 'fim sem separador sobrando');
  assert.equal(ta.selectionStart, ta.value.length, 'cursor logo depois da nota');

  ta.value = 'C G'; ta.selectionStart = ta.selectionEnd = 3;
  ctx.inserirAcorde('Am', { stopPropagation() {} });
  assert.equal(ta.value, 'C · G · Am');

  ta.value = 'C Am'; ta.selectionStart = ta.selectionEnd = 1;
  ctx.inserirAcorde('G', { stopPropagation() {} });
  assert.equal(ta.value, 'C · G · Am', 'meio mantém separador dos dois lados');

  ta.value = 'C G \nAm'; ta.selectionStart = ta.selectionEnd = 4;
  ctx.inserirAcorde('F', { stopPropagation() {} });
  assert.equal(ta.value, 'C · G · F\nAm', 'fim da linha sem pontinho, quebra preservada');
});
