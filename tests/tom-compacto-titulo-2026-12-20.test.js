// 2026-12-20: tom original e tom atual compactos dentro do card do
// título, sem cápsula solta na toolbar nem Tom longe na direita.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function fn(nome) {
  const ini = html.indexOf('function ' + nome + '(');
  assert.ok(ini >= 0, nome);
  let i = html.indexOf('{', ini), d = 0;
  for (let j = i; j < html.length; j++) {
    if (html[j] === '{') d++;
    else if (html[j] === '}' && --d === 0) return html.slice(ini, j + 1);
  }
  throw new Error(nome);
}

function montar() {
  const els = {};
  const el = (id) => els[id] || (els[id] = {
    id, textContent: '', style: {},
    classList: { toggle() {}, contains: () => false }
  });
  const ctx = { console, Math, Number, String, Array, Object,
    document: { getElementById: el } };
  vm.createContext(ctx);
  vm.runInContext(
    "var _TOM_NOTAS = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];\n" +
    ['_transposicaoValida', '_tomOriginalValido', '_tomNomenclatura',
     '_atualizarCabecalhoCifra'].map(fn).join('\n'), ctx);
  return { els, atualizar: ctx._atualizarCabecalhoCifra };
}

test('foto: original D e atual B juntos, discretos, na linha cantor/BPM', () => {
  const c = montar();
  c.atualizar('O Escudo', 'Voz da Verdade', 77, 0, 'B', 'D');
  assert.strictEqual(c.els['cifra-tom'].textContent,
    '· Tom original: D · Tom: B');
  assert.strictEqual(c.els['cifra-tom'].style.display, '');
  assert.strictEqual(c.els['cifra-subtitulo'].style.display, 'flex');
  // Transpor de volta: original some por ser igual, sem espaço morto.
  c.atualizar('O Escudo', 'Voz da Verdade', 77, 0, 'D', 'D');
  assert.strictEqual(c.els['cifra-tom'].textContent, '· Tom: D');
});

test('sem cantor/BPM, sem original e sem tom: nada sobrando', () => {
  const c = montar();
  c.atualizar('Música', '', null, 0, 'B', 'D');
  assert.strictEqual(c.els['cifra-tom'].textContent,
    'Tom original: D · Tom: B');
  c.atualizar('Música', '', null, 0, 'Dm', '');
  assert.strictEqual(c.els['cifra-tom'].textContent, 'Tom: Dm');
  c.atualizar('Música', '', null, 0, '', 'D');
  assert.strictEqual(c.els['cifra-tom'].textContent, 'Tom original: D');
  c.atualizar('Música', '', null, 0, '', '');
  assert.strictEqual(c.els['cifra-tom'].textContent, '');
  assert.strictEqual(c.els['cifra-tom'].style.display, 'none');
  assert.strictEqual(c.els['cifra-subtitulo'].style.display, 'none');
  c.atualizar('', '');
  assert.strictEqual(c.els['cifra-tom'].textContent, '');
});

test('sem cápsula; tom dentro do subtítulo; título longo não é apertado', () => {
  assert.ok(!html.includes('tom-original-badge'));
  assert.ok(!html.includes('tom-original-val'));
  const cab = html.slice(html.indexOf('<div id="cifra-cabecalho">'),
    html.indexOf('<div class="section-grid"'));
  assert.ok(cab.includes(
    '<div id="cifra-titulo-linha"><div id="cifra-titulo"></div></div>'));
  assert.ok(cab.includes(
    '<div id="cifra-subtitulo"><span id="cifra-artista"></span>' +
    '<span id="cifra-bpm"></span><span id="cifra-tom"></span></div>'));
  // Linha cantor/BPM/tons quebra em vez de espremer título/setas.
  assert.match(html, /#cifra-subtitulo \{\s+margin-top: 3px; display: flex; flex-wrap: wrap;/);
  assert.match(html, /#cifra-tom \{\s+flex: 0 1 auto; min-width: 0; white-space: nowrap;\s+font-size: clamp\(11px, 2\.2vw, 13px\)/);
  assert.match(html, /#cifra-titulo \{ flex: 1; min-width: 0; \}/);
  assert.match(html, /\.cifra-nav-btn \{\s+width: 44px; height: 44px; flex: 0 0 44px;/);
});

test('host, evento/Show e visitante alimentam original e atual', () => {
  assert.ok(html.includes(
    "(typeof _tomOriginalEfetivo === 'function') ? _tomOriginalEfetivo() : ''"));
  assert.ok(html.includes('estado.currentSongTomOriginal || \'\''));
  assert.ok(html.includes('currentSongTomOriginal: _tomOriginalEfetivo()'));
  assert.ok(html.includes('toolbar.appendChild(btn);'));
});
