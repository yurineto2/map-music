// Micro ajuste — 2026-12-17: na lista de adicionar ao evento, o +
// não some quando a música entra: vira − aceso e tocar remove da
// setlist (voltar atrás), com a música escura como já estava.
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
  const els = {
    'modal-addmusica': { classList: { add() {}, remove() {} } },
    'modal-addmusica-list': { innerHTML: '', scrollTop: 0 },
    'modal-addmusica-search': { value: '', focus() {} },
    'modal-addmusica-search-clear': { hidden: true },
  };
  const ctx = {
    console,
    document: { getElementById: id => els[id] || null },
    songs: [
      { id: 1, name: 'Zebra', artista: 'Cantora', bpm: 90 },
      { id: 2, name: 'Água Viva', artista: 'Cantor', bpm: 72 },
    ],
    eventos: [{ id: 9, musicIds: [2] }],
    eventoAbertoId: 9,
    _lockScroll() {}, _unlockScroll() {},
    escapeHtml(s) { return s; },
    _i18n(chave) {
      return { noSongs: 'Nenhuma música salva', noResults: 'Nenhum resultado',
        addToEvent: 'Adicionar ao Evento', removeFromEvent: 'Remover do Evento',
        songAddedEvent: 'Adicionada ao evento!',
        songRemovedEvent: 'Removida do evento!' }[chave] || chave;
    },
    salvarEventos() { ctx.salvou = (ctx.salvou || 0) + 1; },
    renderEventoDetalhe() { ctx.renderizou = (ctx.renderizou || 0) + 1; },
    showToast(msg) { ctx.toast = msg; },
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function normStr(', 'function ehAcorde('), ctx);
  vm.runInContext(trecho('// ── ADICIONAR MÚSICA AO EVENTO ──', '// ── Scroll Lock'), ctx);
  return { ctx, els };
}

test('já no evento: escura com − aceso; fora: + normal', () => {
  const { ctx, els } = contexto();
  vm.runInContext('abrirAddMusica()', ctx);
  const lista = els['modal-addmusica-list'].innerHTML;
  assert.ok(lista.includes('modal-addmusica-item added'), 'adicionada continua escura');
  assert.ok(lista.includes('modal-addmusica-minus'), '− no lugar do +');
  assert.ok(lista.includes('removerDoEventoLista(2)'), '− remove a música certa');
  assert.ok(lista.includes('aria-pressed="true"'));
  assert.ok(lista.includes('adicionarAoEvento(1)'), 'quem está fora mantém o +');
  assert.ok(!lista.includes('Já adicionada'), 'texto antigo saiu');
  assert.ok(lista.includes('Cantor'), 'cantor preservado');
});

test('tocar − remove da setlist e volta +; tocar + readiciona no fim', () => {
  const { ctx, els } = contexto();
  vm.runInContext('abrirAddMusica()', ctx);
  vm.runInContext('removerDoEventoLista(2)', ctx);
  assert.deepStrictEqual(ctx.eventos[0].musicIds, [], 'saiu da setlist');
  assert.strictEqual(ctx.salvou, 1);
  assert.strictEqual(ctx.renderizou, 1);
  assert.strictEqual(ctx.toast, 'Removida do evento!');
  assert.ok(!els['modal-addmusica-list'].innerHTML.includes('modal-addmusica-minus'),
    '− voltou a +');
  vm.runInContext('adicionarAoEvento(1)', ctx);
  vm.runInContext('adicionarAoEvento(2)', ctx);
  assert.deepStrictEqual(ctx.eventos[0].musicIds, [1, 2], 'ordem da setlist preservada');
  assert.ok(els['modal-addmusica-list'].innerHTML.includes('removerDoEventoLista(2)'));
  // Remover quem não está no evento não mexe em nada.
  vm.runInContext('removerDoEventoLista(99)', ctx);
  assert.deepStrictEqual(ctx.eventos[0].musicIds, [1, 2]);
});

test('procura ativa e rolagem sobrevivem ao adicionar/remover', () => {
  const { ctx, els } = contexto();
  vm.runInContext('abrirAddMusica()', ctx);
  els['modal-addmusica-search'].value = 'zebra';
  vm.runInContext("_filtrarAddMusica('zebra')", ctx);
  els['modal-addmusica-list'].scrollTop = 37;
  vm.runInContext('adicionarAoEvento(1)', ctx);
  assert.ok(els['modal-addmusica-list'].innerHTML.includes('Zebra'), 'filtro mantido');
  assert.ok(!els['modal-addmusica-list'].innerHTML.includes('Água'), 'filtro mantido');
  assert.strictEqual(els['modal-addmusica-list'].scrollTop, 37, 'rolagem mantida');
});

test('CSS: escura só no texto, − aceso e tocável', () => {
  assert.match(html, /\.modal-addmusica-item\.added > div \{ opacity: 0\.35; \}/,
    'texto escurece como antes');
  assert.ok(!/\.modal-addmusica-item\.added \{[^}]*pointer-events: none/.test(html),
    'item adicionado não bloqueia o toque no −');
  assert.match(html, /\.modal-addmusica-minus \{[^}]*color: #ff8a8a; opacity: 1;/s,
    '− aceso, sem apagar junto com o texto');
  assert.match(html, /\.modal-addmusica-plus \{[^}]*min-width: 44px;/s, 'alvo de toque');
});
