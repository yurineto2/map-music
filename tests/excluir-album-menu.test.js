// Regressão 2026-12-15: o item "Tocar no Show" do menu do álbum fechava
// com </div> em vez de </button>. Esse </div> fechava o próprio menu no
// meio e Remover/Duplicar/Compartilhar/Excluir ficavam fora dele, soltos
// no corpo da página — o Excluir nem aparecia para tocar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

const IDS = ['ctx-abrir', 'ctx-editar-musica', 'ctx-editar-secoes', 'ctx-fav', 'ctx-show',
  'ctx-remover', 'ctx-duplicar', 'ctx-compartilhar', 'ctx-deletar'];

test('os 9 itens ficam dentro do menu do álbum (aninhamento do navegador)', () => {
  const ini = html.indexOf('<div class="album-ctx-menu" id="album-ctx-menu"');
  const fim = html.indexOf('<!-- MODAL EDITOR DE FOTO', ini);
  assert.ok(ini > 0 && fim > ini, 'menu do álbum não encontrado');
  const trecho = html.slice(ini, fim);

  // Simula a pilha de elementos do navegador: fechar uma tag desempilha
  // até ela, descartando o que ficou aberto no meio (foi o defeito).
  const pilha = [];
  const pais = {};
  const tagRe = /<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  let m;
  while ((m = tagRe.exec(trecho)) !== null) {
    const [, fecha, tag, attrs, autoFecha] = m;
    const nome = tag.toLowerCase();
    if (fecha) {
      const i = pilha.map(p => p.tag).lastIndexOf(nome);
      if (i >= 0) pilha.length = i;
      continue;
    }
    const id = (attrs.match(/\bid="([^"]+)"/) || [])[1];
    if (id && IDS.includes(id)) pais[id] = pilha.map(p => p.id);
    if (!autoFecha && !['svg', 'path', 'line', 'circle', 'rect', 'polygon', 'polyline', 'br', 'img', 'input'].includes(nome)) {
      pilha.push({ tag: nome, id });
    }
  }
  for (const id of IDS) {
    assert.ok(pais[id], id + ' não encontrado no menu');
    assert.ok(pais[id].includes('album-ctx-menu'),
      id + ' ficou fora do menu (pais: ' + pais[id].join('>') + ')');
  }
  // Nenhum item fecha com a tag errada.
  assert.doesNotMatch(trecho, /Tocar no Show<\/span>\s*<\/div>/);
  assert.match(trecho, /Tocar no Show<\/span>\s*<\/button>/);
});

test('vizinhos do menu: cada ação continua ligada e visível no seu modo', () => {
  const abrir = html.slice(html.indexOf('function abrirCtxMenu'), html.indexOf('function fecharCtxMenu'));
  for (const id of ['ctx-fav', 'ctx-duplicar', 'ctx-deletar']) {
    assert.match(abrir, new RegExp("getElementById\\('" + id + "'\\)\\.style\\.display\\s*= modo === 'biblioteca' \\? 'flex' : 'none'"), id);
  }
  for (const id of ['ctx-show', 'ctx-remover']) {
    assert.match(abrir, new RegExp("getElementById\\('" + id + "'\\)\\.style\\.display\\s*= modo === 'evento'\\s+\\? 'flex' : 'none'"), id);
  }
  assert.match(abrir, /getElementById\('ctx-editar-musica'\)\.style\.display = 'flex'/);
  assert.match(abrir, /getElementById\('ctx-editar-secoes'\)\.style\.display = 'flex'/);
  assert.match(abrir, /getElementById\('ctx-abrir'\)\.style\.display\s*= 'flex'/);
  assert.match(abrir, /getElementById\('ctx-compartilhar'\)\.style\.display = 'flex'/);

  const acao = html.slice(html.indexOf('function ctxAcao'), html.indexOf('function duplicarMusica'));
  for (const [nome, fn] of [['abrir', 'loadSongBiblioteca'], ['editar-musica', 'abrirEditarMusica'], ['editar-secoes', 'loadSongBiblioteca'],
    ['fav', 'favoritarBiblioteca'], ['duplicar', 'duplicarMusica'],
    ['compartilhar', 'compartilharMusica'], ['deletar', 'deleteSongBiblioteca'],
    ['remover', 'removerDoEvento'], ['show', 'ativarShowEvento']]) {
    assert.match(acao, new RegExp("acao === '" + nome + "'[\\s\\S]*?" + fn + '\\('), nome);
  }
  // Excluir evento continua com confirmação no overlay acima da biblioteca.
  assert.match(html, /function deletarEvento[\s\S]*?overlay\.style\.cssText = _overlayBg\(\);/);
});

test('excluir álbum: confirmação remove a música e grava local + backup', () => {
  const ini = html.indexOf('function deleteSongBiblioteca');
  const fim = html.indexOf('// ── ABA EVENTOS', ini);
  assert.ok(ini > 0 && fim > ini);
  const fonte = html.slice(ini, fim);

  function el() {
    return {
      style: {}, children: [], textContent: '', innerHTML: '', onclick: null,
      setAttribute() {}, addEventListener() {},
      appendChild(c) { this.children.push(c); return c; },
      remove() { this.removido = true; },
    };
  }
  const chamadas = { storage: 0, backup: null, render: null, toast: null };
  const corpo = el();
  const ctx = {
    songs: [{ id: 1, name: 'Fica' }, { id: 2, name: 'Sai' }], eventos: [], currentSongIndex: -1, salvarEventos: () => {},
    document: {
      querySelector: () => null,
      createElement: () => el(),
      body: corpo,
      getElementById: () => ({ value: '' }),
    },
    window: {},
    _fbBackupMusicas: () => { chamadas.backup = ctx.songs.map(s => s.id); },
    updateStorage: () => { chamadas.storage++; },
    renderBiblioteca: f => { chamadas.render = f; },
    showToast: t => { chamadas.toast = t; },
    _i18n: k => k,
    _overlayBg: () => 'position:fixed;z-index:400100;',
    _boxBg: extra => extra,
    _txtColor: () => '#fff',
    _txtSecColor: () => '#aaa',
    _bloquearFantasma: () => {},
  };
  vm.createContext(ctx);
  vm.runInContext(fonte + '\ndeleteSongBiblioteca(2, null);', ctx);

  // Overlay de confirmação foi para o corpo, acima da biblioteca.
  assert.strictEqual(corpo.children.length, 1);
  const overlay = corpo.children[0];
  assert.strictEqual(overlay.style.zIndex, '100000001');
  const box = overlay.children[0];
  const btns = box.children[box.children.length - 1];
  const [btnCancel, btnConfirm] = btns.children;
  assert.strictEqual(btnCancel.textContent, 'cancel');
  assert.strictEqual(btnConfirm.textContent, 'delete');

  // Antes de confirmar, nada foi excluído.
  assert.deepStrictEqual(ctx.songs.map(s => s.id), [1, 2]);

  btnConfirm.onclick();
  assert.deepStrictEqual(ctx.songs.map(s => s.id), [1], 'música excluída da biblioteca');
  assert.strictEqual(chamadas.storage, 1, 'gravou no aparelho');
  assert.deepStrictEqual(chamadas.backup, [1], 'fila protegida sem a excluída');
  assert.strictEqual(chamadas.render, '', 'biblioteca redesenhada');
  assert.strictEqual(chamadas.toast, 'songDeleted');
});
