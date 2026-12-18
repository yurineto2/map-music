// Ajuste micro — 2026-12-15: só a lista de escolher música dentro do
// evento (botão +) em ordem alfabética, com campo de procura.
// Não reordena biblioteca/evento/show nem a ordem salva no evento.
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

function contexto() {
  const item = {
    innerHTML: '<div><span>Zebra</span><br><small>90 BPM</small></div>' +
      '<button class="modal-addmusica-plus">+</button>',
    onclick: function () {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      contains(c) { return this._s.has(c); },
    },
  };
  const els = {
    'modal-addmusica': {
      classList: {
        _s: new Set(),
        add(c) { this._s.add(c); },
        remove(c) { this._s.delete(c); },
        contains(c) { return this._s.has(c); },
      },
    },
    'modal-addmusica-list': {
      innerHTML: '',
      querySelector() { return item; },
    },
    'modal-addmusica-search': {
      value: 'antigo', focou: false,
      focus() { this.focou = true; },
    },
    'modal-addmusica-search-clear': { hidden: false },
  };
  const ctx = {
    console,
    document: { getElementById: id => els[id] || null },
    songs: [
      { id: 1, name: 'Zebra', bpm: 90 },
      { id: 2, name: 'Água Viva', bpm: 72 },
      { id: 3, name: 'agua viva', bpm: 73 },
      { id: 4, name: 'Música 10', bpm: 80 },
      { id: 5, name: 'Música 2', bpm: 81 },
    ],
    eventos: [{ id: 9, musicIds: [] }],
    eventoAbertoId: 9,
    _lockScroll() { ctx.travou = true; },
    _unlockScroll() { ctx.destravou = true; },
    _i18n(chave) {
      return { noSongs: 'Nenhuma música salva', noResults: 'Nenhum resultado',
        alreadyAdded: 'Já adicionada', songAddedEvent: 'Adicionada ao evento!' }[chave] || chave;
    },
    salvarEventos() { ctx.salvou = (ctx.salvou || 0) + 1; },
    renderEventoDetalhe() { ctx.renderizou = true; },
    showToast() {},
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function normStr(', 'function ehAcorde('), ctx);
  vm.runInContext(trecho('// ── ADICIONAR MÚSICA AO EVENTO ──', '// ── Scroll Lock'), ctx);
  return { ctx, els, item };
}

function idsNaLista(els) {
  return [...els['modal-addmusica-list'].innerHTML.matchAll(/modal-addmusica-item[^>]*onclick="adicionarAoEvento\((\d+)\)"/g)]
    .map(m => Number(m[1]));
}

test('lista do evento em ordem alfabética estável, sem reordenar os dados', () => {
  const { ctx, els } = contexto();
  const ordemBiblioteca = ctx.songs.map(s => s.id);
  vm.runInContext('abrirAddMusica()', ctx);
  assert.deepStrictEqual(idsNaLista(els), [2, 3, 5, 4, 1],
    'Água/agua (empate mantém a ordem original), Música 2 antes de 10, Zebra por último');
  assert.deepStrictEqual(ctx.songs.map(s => s.id), ordemBiblioteca, 'biblioteca não foi reordenada');
  assert.deepStrictEqual(ctx.eventos[0].musicIds, [], 'ordem salva do evento intacta');
  assert.strictEqual(els['modal-addmusica-search'].value, '', 'procura nasce limpa ao abrir');
  assert.strictEqual(els['modal-addmusica-search-clear'].hidden, true);
  assert.ok(els['modal-addmusica'].classList.contains('show'), 'modal abriu como antes');
});

test('procura filtra sem acento/caixa, mostra sem resultado e limpar restaura', () => {
  const { ctx, els } = contexto();
  vm.runInContext('abrirAddMusica()', ctx);
  vm.runInContext("_filtrarAddMusica('AGUA')", ctx);
  assert.deepStrictEqual(idsNaLista(els), [2, 3], 'AGUA acha Água Viva e agua viva');
  assert.strictEqual(els['modal-addmusica-search-clear'].hidden, false, 'botão limpar aparece');
  vm.runInContext("_filtrarAddMusica('musica 1')", ctx);
  assert.deepStrictEqual(idsNaLista(els), [4], 'procura sem acento acha Música 10');
  vm.runInContext("_filtrarAddMusica('xyz-inexistente')", ctx);
  assert.deepStrictEqual(idsNaLista(els), []);
  assert.ok(els['modal-addmusica-list'].innerHTML.includes('Nenhum resultado'),
    'estado sem resultado');
  els['modal-addmusica-search'].value = 'xyz-inexistente';
  vm.runInContext('_limparBuscaAddMusica()', ctx);
  assert.strictEqual(els['modal-addmusica-search'].value, '');
  assert.ok(els['modal-addmusica-search'].focou, 'limpar devolve o foco à procura');
  assert.strictEqual(els['modal-addmusica-search-clear'].hidden, true);
  assert.deepStrictEqual(idsNaLista(els), [2, 3, 5, 4, 1], 'lista completa volta alfabética');
});

test('adicionar com procura ativa e fechar continuam como antes', () => {
  const { ctx, els, item } = contexto();
  vm.runInContext('abrirAddMusica()', ctx);
  vm.runInContext("_filtrarAddMusica('zebra')", ctx);
  assert.deepStrictEqual(idsNaLista(els), [1]);
  vm.runInContext('adicionarAoEvento(1)', ctx);
  assert.deepStrictEqual(ctx.eventos[0].musicIds, [1], 'música entrou no evento');
  assert.strictEqual(ctx.salvou, 1);
  assert.ok(ctx.renderizou);
  assert.ok(els['modal-addmusica-list'].innerHTML.includes('modal-addmusica-item added'),
    'item escurece sem fechar o modal');
  assert.ok(els['modal-addmusica-list'].innerHTML.includes('modal-addmusica-minus'),
    '+ vira − aceso para poder voltar atrás');
  assert.ok(els['modal-addmusica'].classList.contains('show'), 'modal segue aberto');
  // Refiltrar mantém o estado adicionada/− vindo dos dados do evento.
  vm.runInContext("_filtrarAddMusica('zebra')", ctx);
  assert.ok(els['modal-addmusica-list'].innerHTML.includes('modal-addmusica-item added'));
  assert.ok(els['modal-addmusica-list'].innerHTML.includes('removerDoEventoLista(1)'));
  vm.runInContext('fecharAddMusica()', ctx);
  assert.ok(!els['modal-addmusica'].classList.contains('show'), 'fechar como antes');
  assert.ok(ctx.destravou);
});

test('campo de procura só neste modal, com limpar e alvo de toque', () => {
  const modal = trecho('<!-- MODAL ADICIONAR MÚSICA AO EVENTO -->', '<!-- INDICADOR DE MUSICA NO MODO SHOW -->');
  assert.ok(modal.includes('id="modal-addmusica-search"'));
  assert.ok(modal.includes('oninput="_filtrarAddMusica(this.value)"'), 'filtra enquanto digita');
  assert.ok(modal.includes('onclick="_limparBuscaAddMusica()"'), 'limpar procura');
  assert.ok(modal.includes('placeholder="Buscar música..."'));
  assert.match(html, /\.modal-addmusica-search input \{[^}]*height: 44px;[^}]*font-size: 16px;/s,
    'alvo de 44px e fonte 16px (sem zoom no iPhone)');
  assert.match(html, /\.modal-addmusica-search-clear \{[^}]*width: 44px; height: 44px;/s);
  assert.strictEqual((html.match(/id="modal-addmusica-search"/g) || []).length, 1,
    'um único campo, só neste modal');
});
