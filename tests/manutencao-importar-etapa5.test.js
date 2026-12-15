'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function carregarParser() {
  const inicio = html.indexOf('let cifraMetadados =');
  const fim = html.indexOf('\nfunction aplicarCifra()', inicio);
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(
    html.slice(html.indexOf('function normStr'), html.indexOf('function ehAcorde')) +
    '\n' + html.slice(inicio, fim) +
    '\nthis.parsearCifra=parsearCifra;this.meta=()=>cifraMetadados;this.ehAcorde=ehAcorde;',
    ctx);
  return ctx;
}

function carregarDicionario() {
  const ini = html.indexOf('<script id="map-chord-dictionary-script">');
  const fim = html.indexOf('</script>', ini);
  let src = html.slice(html.indexOf('>', ini) + 1, fim);
  src = src.replace(/\}\)\(\);\s*$/,
    'window.__d={get:()=>({root,quality,mode,bassRoot})};\n})();');
  const els = {};
  const el = (id) => els[id] || (els[id] = {
    id, innerHTML: '', textContent: '', value: '', hidden: true,
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, f) { if (f) this._s.add(c); else this._s.delete(c); },
      contains(c) { return this._s.has(c); },
    },
    setAttribute() {}, addEventListener() {},
  });
  const ctx = {
    console,
    document: { getElementById: el, addEventListener() {} },
    _lockScroll() {}, _unlockScroll() {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { ctx, el };
}

test('etapa5: CM7 é tétrade maior, Cm7 menor; desconhecido não finge', () => {
  const { ctx } = carregarDicionario();
  assert.equal(ctx.mapChordSearch('CM7'), true);
  assert.equal(ctx.__d.get().quality, 'maj7');
  assert.equal(ctx.mapChordSearch('Cm7'), true);
  assert.equal(ctx.__d.get().quality, 'minor7');
  assert.equal(ctx.mapChordSearch('C7M'), true);
  assert.equal(ctx.__d.get().quality, 'maj7');
  assert.equal(ctx.mapChordSearch('C4'), true);
  assert.equal(ctx.__d.get().quality, 'sus4');
  assert.equal(ctx.mapChordSearch('A#m-7'), true);
  assert.equal(ctx.__d.get().quality, 'minor7');
  assert.equal(ctx.mapChordSearch('Xyz'), false);
  // Catálogo de nota desconhecida: mensagem própria, sem resultado velho.
  ctx.abrirMapaNota('Xyz', null);
  assert.match(html, /Não reconheci este acorde/);
});

test('etapa5: importar reconhece m-7 e capo fora do seletor não entra', () => {
  const { parsearCifra, meta, ehAcorde } = carregarParser();
  assert.equal(ehAcorde('A#m-7'), true);
  assert.equal(ehAcorde('Cø7'), true);
  const secoes = parsearCifra([
    'Titulo', 'Artista', 'Capotraste: 14ª casa',
    '[Intro] A#m-7 Cø7', '[Verso]', 'C G', 'linha qualquer aqui',
  ].join('\n'));
  assert.match(secoes[0].conteudo, /A#m-7/);
  assert.equal(meta().capotraste, null);
});

test('etapa5: reabrir importar limpa estado; arquivo trava Analisar', () => {
  const abrir = html.slice(html.indexOf('function abrirModalCifra()'),
    html.indexOf('function fecharModalCifra()'));
  for (const trecho of ['cifra-titulo-input', 'cifra-artista-input',
    '_cifraSecoesBase = []', '_cifraCapoAtual = 0', "_selCapo.value = '0'"]) {
    assert.ok(abrir.includes(trecho), trecho);
  }
  assert.match(html, /_travarLeitura\(true\)/);
  assert.match(html, /reader\.onerror/);
  assert.match(html, /cifra club\( document\)\?/i);
  assert.match(html, /<button type="button" id="cifra-file-area"/);
  assert.match(html, /accept="[^"]*\.doc"/);
  assert.doesNotMatch(html, /ehLinhaDeAcordesPDF|primeiroComCor|mapClearChordExtensions|cifra-preview-chord/);
});

test('etapa5: alvos 44px e swipe sem pinça/botão', () => {
  assert.match(html, /\.preview-pergunta-btn \{\n  min-height: 44px;/);
  assert.match(html, /\.chdict-pill\{[^}]*min-height:44px/);
  assert.match(html, /\.chdict-gallery-btn\{min-height:44px;min-width:44px/);
  assert.match(html, /e\.touches\.length>1/);
  assert.match(html, /closest\('button,input,\.chdict-quality-menu'\)/);
  assert.match(html, /aria-pressed/);
});
