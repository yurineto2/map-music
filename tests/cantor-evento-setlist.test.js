// Ajuste micro — 2026-12-15: só mostrar o cantor/artista salvo no
// evento (cartões e lista do +) e no setlist compartilhado
// (texto, modal, link público e PDF). Nada mais muda.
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

const MUSICAS = [
  { id: 1, name: 'Água Viva', artista: 'Cantor Um', bpm: 72, tags: [], parts: [{ title: 'Intro' }] },
  { id: 2, name: 'Sem Cantor', artista: '', bpm: 90, tags: [], parts: [] },
];

function elemento() {
  return {
    innerHTML: '', innerText: '', value: '',
    style: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); },
    },
  };
}

function contextoBase(els) {
  const ctx = {
    console,
    document: { getElementById: id => els[id] || null },
    songs: JSON.parse(JSON.stringify(MUSICAS)),
    eventos: [{ id: 9, nome: 'Culto', data: '2026-12-20', musicIds: [1, 2] }],
    eventoAbertoId: 9,
    _i18n(chave) {
      return { setlistTitle: 'Setlist', setlistNoSongs: 'sem músicas',
        setlistShareError: 'erro', noSongs: 'Nenhuma música salva',
        noResults: 'Nenhum resultado', alreadyAdded: 'Já adicionada',
        emptyEvent: 'Evento vazio', addSongsHint: 'Toque em +' }[chave] || chave;
    },
    _i18nLang: 'pt',
    showToast() {},
    _musicaComAjusteEvento: (s, ev) => (ev && ev.ajustes && ev.ajustes[String(s.id)])
      ? Object.assign({}, s, ev.ajustes[String(s.id)]) : s,
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function escapeHtml(', '// ─── FIREBASE HELPERS'), ctx);
  return ctx;
}

test('cartões do evento e lista do + mostram cantor junto de nome/BPM', () => {
  const els = {
    'evento-grid': elemento(),
    'evento-search': elemento(),
    'modal-addmusica-list': elemento(),
    'modal-addmusica-search-clear': elemento(),
  };
  const ctx = contextoBase(els);
  vm.runInContext(trecho('const ALBUM_PALETTES', 'function _mergeEventos'), ctx);
  ctx._initEventoDragDrop = () => {};
  vm.runInContext(trecho('function normStr(', 'function ehAcorde('), ctx);
  vm.runInContext(trecho('function renderEventoDetalhe()', 'function removerDoEvento('), ctx);
  vm.runInContext(trecho('// ── ADICIONAR MÚSICA AO EVENTO ──', '// ── Scroll Lock'), ctx);

  vm.runInContext('renderEventoDetalhe()', ctx);
  const grid = els['evento-grid'].innerHTML;
  assert.ok(grid.includes('Água Viva') && grid.includes('Cantor Um'),
    'cartão do evento mostra nome e cantor');
  assert.ok(grid.includes('72 BPM'), 'BPM preservado no cartão');
  assert.ok(grid.includes('Sem Cantor') && grid.includes('90 BPM'),
    'música sem cantor continua normal');
  assert.ok(!grid.includes('undefined'), 'sem artista não vira undefined');

  vm.runInContext("_renderAddMusica('')", ctx);
  const lista = els['modal-addmusica-list'].innerHTML;
  assert.ok(lista.includes('Cantor Um · 72 BPM'), 'lista do + mostra cantor · BPM');
  assert.ok(lista.includes('<small>90 BPM</small>'), 'sem cantor, só o BPM como antes');
  // Ordem alfabética e procura intactas.
  assert.ok(lista.indexOf('Água Viva') < lista.indexOf('Sem Cantor'), 'ordem alfabética mantida');
  vm.runInContext("_renderAddMusica('agua')", ctx);
  assert.ok(els['modal-addmusica-list'].innerHTML.includes('Cantor Um'),
    'procura continua achando pelo nome');
});

test('compartilhar setlist leva cantor no texto, modal e dados do link', async () => {
  const els = {
    'modal-setlist-publico': elemento(),
    'setlist-pub-titulo': elemento(),
    'setlist-pub-data': elemento(),
    'setlist-pub-link': elemento(),
    'setlist-pub-lista': elemento(),
  };
  const ctx = contextoBase(els);
  let dadosPublicos = null;
  ctx.window = {
    _fbReady: true,
    location: { origin: 'https://map-music-eb8aa.web.app', pathname: '/' },
    _fb: {
      criarSetlistPublico: async (slug, dados) => { dadosPublicos = dados; return true; },
    },
  };
  ctx.navigator = {}; // sem share nativo: cai no modal
  ctx._getUid = () => 'uid-teste';
  vm.runInContext(trecho('async function compartilharSetlist()', '// ─── COMPARTILHAR UMA MÚSICA'), ctx);
  // _gerarSlug fica fora do trecho; o evento já tem slug público.
  ctx.eventos[0]._pubSlug = 'abcd1234';
  await vm.runInContext('compartilharSetlist()', ctx);

  const texto = els['modal-setlist-publico']._shareText;
  assert.ok(texto.includes('1. Água Viva — Cantor Um — 72 BPM'),
    'texto compartilhado com cantor: ' + texto);
  assert.ok(texto.includes('2. Sem Cantor — 90 BPM'), 'sem cantor, linha como antes');
  assert.ok(els['setlist-pub-lista'].innerHTML.includes('Cantor Um'),
    'modal do setlist mostra cantor');
  assert.strictEqual(dadosPublicos.musicas[0].artista, 'Cantor Um',
    'link público guarda o cantor');
  assert.strictEqual(dadosPublicos.musicas[1].artista, '', 'sem cantor vai vazio, sem inventar');
});

test('tela do link público e PDF do setlist mostram cantor', async () => {
  const els = {
    'setlist-readonly-view': elemento(),
    'srv-titulo': elemento(),
    'srv-data': elemento(),
    'srv-lista': elemento(),
  };
  const ctx = contextoBase(els);
  ctx.window = {
    location: { search: '?setlist=abcd1234' },
    _fb: {
      _get: async () => ({
        nome: 'Culto', data: '2026-12-20',
        musicas: [
          { pos: 1, nome: 'Água Viva', artista: 'Cantor Um', bpm: 72, tags: '' },
          { pos: 2, nome: 'Sem Cantor', bpm: 90, tags: '' },
        ],
      }),
    },
  };
  ctx.URLSearchParams = URLSearchParams;
  vm.runInContext(trecho('async function _verificarSetlistPublico()', 'function exportarSetlistPDF()'), ctx);
  await vm.runInContext('_verificarSetlistPublico()', ctx);
  const lista = els['srv-lista'].innerHTML;
  assert.ok(lista.includes('Água Viva') && lista.includes('Cantor Um') && lista.includes('72 BPM'),
    'link público mostra nome, cantor e BPM');
  assert.ok(lista.includes('Sem Cantor') && !lista.includes('undefined'),
    'setlist antigo sem cantor não quebra');

  let pdfHtml = '';
  ctx.window.open = () => ({ document: { write(h) { pdfHtml = h; }, close() {} } });
  vm.runInContext(trecho('function exportarSetlistPDF()', '// Backup em arquivo:'), ctx);
  vm.runInContext('exportarSetlistPDF()', ctx);
  assert.ok(pdfHtml.includes('Água Viva') && pdfHtml.includes('Cantor Um'),
    'PDF/imagem do setlist mostra cantor');
  assert.ok(pdfHtml.includes('72 BPM'), 'BPM preservado no PDF');
});

test('contrato: cantor sanitizado no payload público e texto sem estourar', () => {
  const criar = trecho('async criarSetlistPublico(', 'async criarMusicaPublica(');
  assert.ok(criar.includes("artista: String(m.artista || '').slice(0, 160)"),
    'artista entra sanitizado, sem mudar regras nem outros campos');
  assert.match(html, /\.modal-addmusica-item > div \{ min-width: 0; \}/,
    'lista do + não estoura em celular/tablet/PC');
  assert.match(html, /\.modal-addmusica-item small \{[^}]*text-overflow: ellipsis;/s,
    'cantor longo corta com reticências');
  assert.match(html, /\.album-meta \{[^}]*text-overflow: ellipsis;/s,
    'cantor no cartão do evento corta com reticências');
});
