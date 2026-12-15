// Manutenção geral — etapa 1 (botões da biblioteca), 2026-12-15.
// Causa do "aperto Excluir e nada acontece": deleteSongBiblioteca e
// deletarEvento chamavam _txtSecColor(), que não existia — a função
// quebrava (ReferenceError) antes de anexar a confirmação na tela.
// O teste anterior mockava o helper, então não pegava. Aqui os helpers
// reais entram no contexto, sem mock.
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
    style: {}, children: [], textContent: '', innerHTML: '', onclick: null,
    listeners: {},
    setAttribute() {},
    addEventListener(tipo, fn) { this.listeners[tipo] = fn; },
    appendChild(c) { this.children.push(c); return c; },
    remove() { this.removido = true; },
  };
}

function contexto() {
  const chamadas = { storage: 0, backup: null, render: null, renderEv: null, toast: null, salvarEv: 0 };
  const corpo = el();
  const grid = el();
  const ctx = {
    songs: [{ id: 1, name: 'Fica' }, { id: 2, name: 'Sai' }],
    eventos: [{ id: 9, nome: 'Culto', musicIds: [1, 2] }],
    currentSongIndex: 1,
    document: {
      querySelector: () => null,
      createElement: () => el(),
      body: corpo,
      getElementById: id => (id === 'notes-grid' ? grid : { value: '' }),
    },
    localStorage: { getItem: () => 'uid-teste' },
    window: { _fb: { backupMusicas: (uid, songs) => { chamadas.backup = songs.map(s => s.id); return Promise.resolve(); } } },
    updateStorage: () => { chamadas.storage++; },
    salvarEventos: () => { chamadas.salvarEv++; },
    renderBiblioteca: f => { chamadas.render = f; },
    renderEventos: f => { chamadas.renderEv = f; },
    mostrarBibMain: () => {},
    showToast: t => { chamadas.toast = t; },
    _i18n: k => k,
    setTimeout,
  };
  vm.createContext(ctx);
  // Helpers REAIS do app (sem mock): é aqui que o defeito morava.
  vm.runInContext(
    trecho('function _overlayBg()', 'function _admMsgFechar()') +
    trecho('function _bloquearFantasma()', 'renderSetlist();').replace('renderSetlist();', '') +
    trecho('function deleteSongBiblioteca', '// ── ABA EVENTOS') +
    trecho('function deletarEvento', '// ── DETALHE DO EVENTO'),
    ctx);
  return { ctx, chamadas, corpo, grid };
}

test('excluir álbum: confirmação aparece (helpers reais) e confirmar exclui', () => {
  const { ctx, chamadas, corpo } = contexto();
  vm.runInContext('deleteSongBiblioteca(2, null);', ctx);
  assert.strictEqual(corpo.children.length, 1, 'confirmação anexada na tela');
  const overlay = corpo.children[0];
  const box = overlay.children[0];
  const [btnCancel, btnConfirm] = box.children[box.children.length - 1].children;
  assert.strictEqual(btnConfirm.textContent, 'delete');
  assert.deepStrictEqual(ctx.songs.map(s => s.id), [1, 2], 'nada excluído antes de confirmar');

  btnConfirm.onclick();
  assert.deepStrictEqual(ctx.songs.map(s => s.id), [1], 'álbum excluído');
  assert.deepStrictEqual(ctx.eventos[0].musicIds, [1], 'id removido dos eventos');
  assert.strictEqual(chamadas.salvarEv, 1, 'eventos gravados');
  assert.strictEqual(ctx.currentSongIndex, -1, 'carregada excluída limpa o índice');
  assert.strictEqual(chamadas.storage, 1, 'gravou no aparelho');
  assert.deepStrictEqual(chamadas.backup, [1], 'backup sem a excluída');
  assert.strictEqual(chamadas.toast, 'songDeleted');

  // Cancelar/backdrop não quebra (ghost blocker real).
  vm.runInContext('deleteSongBiblioteca(1, null);', ctx);
  const overlay2 = corpo.children[corpo.children.length - 1];
  const box2 = overlay2.children[0];
  const btnCancel2 = box2.children[box2.children.length - 1].children[0];
  btnCancel2.onclick();
  assert.deepStrictEqual(ctx.songs.map(s => s.id), [1], 'cancelar mantém');
  assert.ok(btnCancel, 'botão cancelar existe');
});

test('excluir evento: confirmação aparece (helpers reais) e confirmar exclui', () => {
  const { ctx, chamadas, corpo } = contexto();
  vm.runInContext('deletarEvento(9, null);', ctx);
  assert.strictEqual(corpo.children.length, 1, 'confirmação anexada na tela');
  const box = corpo.children[0].children[0];
  const btnConfirm = box.children[box.children.length - 1].children[1];
  assert.strictEqual(btnConfirm.textContent, 'Excluir');
  btnConfirm.onclick();
  assert.deepStrictEqual(ctx.eventos, [], 'evento excluído');
  assert.strictEqual(chamadas.salvarEv, 1);
  assert.strictEqual(chamadas.toast, 'eventDeleted');
});

test('auditoria: nenhuma chamada _funcao sem definição no app', () => {
  const definidas = new Set([...html.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]));
  for (const m of html.matchAll(/(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=/g)) definidas.add(m[1]);
  for (const m of html.matchAll(/window\.([A-Za-z_$][\w$]*)\s*=/g)) definidas.add(m[1]);
  for (const m of html.matchAll(/(?:async\s+)?(_[A-Za-z][\w$]*)\s*\([^)]*\)\s*\{/g)) definidas.add(m[1]); // métodos de objeto
  const chamadas = new Set([...html.matchAll(/(?<![\w$.])(_[A-Za-z][\w$]*)\s*\(/g)].map(m => m[1]));
  const faltando = [...chamadas].filter(nome => !definidas.has(nome));
  assert.deepStrictEqual(faltando, [], 'funções chamadas sem existir: ' + faltando.join(', '));
  assert.doesNotMatch(html, /_antiGhostClick/);
});

test('auditoria: todo onclick/oninput da biblioteca aponta para função existente', () => {
  const definidas = new Set([...html.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]));
  for (const m of html.matchAll(/window\.([A-Za-z_$][\w$]*)\s*=/g)) definidas.add(m[1]);
  const biblioteca = [
    'fecharBiblioteca', 'bibTab', '_bibDebouncedRender', '_bibOrdenar',
    'voltarEventos', '_evMoreToggle', '_evMoreAcao', 'ativarShowEvento',
    'abrirAddMusica', 'fecharAddMusica', 'adicionarAoEvento',
    'fecharEditarMusica', 'salvarEditarMusica', '_tagCustomAdicionar',
    'fecharModalEvento', 'salvarEvento', 'mmAbrirSeletor',
    'abrirCtxMenu', 'ctxAcao', 'loadSongBiblioteca', 'abrirEventoDetalhe',
    'abrirMenuEvento', '_evMenuVer', '_evMenuEditar', '_evMenuDeletar',
    'abrirModalEvento', 'renderEventoDetalhe',
  ];
  for (const nome of biblioteca) assert.ok(definidas.has(nome), nome + ' não existe');
});

test('chips e botões pequenos da biblioteca: botão de verdade, alvo de toque', () => {
  assert.match(html, /<button type="button" class="tag-chip/);
  assert.match(html, /<button type="button" class="tag-editor-chip/);
  assert.doesNotMatch(html, /<div class="tag-chip/);
  assert.doesNotMatch(html, /<div class="tag-editor-chip/);
  assert.match(html, /\.sort-btn \{\s+min-height: 40px;/);
  assert.match(html, /\.tag-chip \{\s+min-height: 40px;/);
  assert.match(html, /\.evento-menu-item \{\s+min-height: 44px;/);
  assert.match(html, /\.biblioteca-close \{\s+min-height: 40px;/);
});

test('fechar a biblioteca fecha os menus flutuantes dela', () => {
  const fechar = trecho('function fecharBiblioteca()', 'function mostrarBibMain()');
  assert.match(fechar, /fecharCtxMenu\(\)/);
  assert.match(fechar, /_fecharMenuEvento\(\)/);
  assert.match(fechar, /ev-more-drop/);
});
