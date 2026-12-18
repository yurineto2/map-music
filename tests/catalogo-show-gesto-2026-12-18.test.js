// Catálogo de acordes no Modo Show — 2026-12-18: pressionar a nota
// abre o catálogo; passar as posições vazava para a tela debaixo e as
// músicas atrás trocavam. Isolamento igual ao da principal: arrastar/
// rolar o catálogo não troca música, não rola a cifra, não fecha
// indevido; fechar volta ao Show na mesma música/posição.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const a = html.indexOf(inicio);
  assert.ok(a >= 0, 'trecho: ' + inicio);
  const b = html.indexOf(fim, a);
  assert.ok(b > a, 'fim: ' + fim);
  return html.slice(a, b);
}

test('CSS: catálogo contido, sem rolagem encadeada para a cifra', () => {
  assert.match(html, /#chord-dictionary-overlay\{[^}]*overscroll-behavior:contain/);
  assert.match(html, /#chord-dictionary-overlay\{[^}]*touch-action:pan-y/);
  assert.match(html, /\.chdict-content\{[^}]*overscroll-behavior:contain/);
  assert.match(html, /#mapa-nota-popup\{[^}]*overscroll-behavior:contain/);
  assert.match(html, /#mapa-nota-popup\{[^}]*touch-action:pan-y/);
});

function montarBloqueio({ mapaAberto, dictAberto }) {
  const els = {
    'mapa-nota-popup': { classList: { contains: c => c === 'show' && mapaAberto } },
    'chord-dictionary-overlay': { classList: { contains: c => c === 'show' && dictAberto } },
  };
  const sandbox = { console,
    _showPainelAberto: () => false,
    document: { getElementById: id => els[id] || null } };
  vm.createContext(sandbox);
  vm.runInContext(trecho('function _showGestoBloqueado', '\nfunction togglePerf'), sandbox);
  return sandbox._showGestoBloqueado;
}
const alvoCifra = { closest: () => null };

test('Show: catálogo aberto bloqueia swipe/setas mesmo fora da abazinha', () => {
  assert.strictEqual(montarBloqueio({ mapaAberto: true })(alvoCifra), true,
    'abazinha aberta: dedo na cifra não troca a música');
  assert.strictEqual(montarBloqueio({ dictAberto: true })(alvoCifra), true,
    'dicionário aberto: passar posições não troca a música');
  assert.strictEqual(montarBloqueio({})(alvoCifra), false,
    'sem catálogo, swipe do Show continua valendo');
  const dentroDict = { closest: sel => sel.includes('#chord-dictionary-overlay') ? {} : null };
  assert.strictEqual(montarBloqueio({})(dentroDict), true,
    'alvo dentro do dicionário bloqueado pelo seletor');
});

function montarSwipe() {
  const ouvintes = {};
  const el = { addEventListener: (tipo, fn, op) => { ouvintes[tipo] = { fn, op }; } };
  const movimentos = [];
  const sandbox = { console, window: { mapChordGalleryMove: d => movimentos.push(d) } };
  vm.createContext(sandbox);
  vm.runInContext(trecho('function _mapaSwipe(el){', '\n_mapaSwipe(document'), sandbox);
  sandbox._mapaSwipe(el);
  return { ouvintes, movimentos };
}
function eventoTouch(x, y, extras) {
  return Object.assign({ touches: [{ clientX: x, clientY: y }],
    changedTouches: [{ clientX: x, clientY: y }],
    target: { closest: () => null }, cancelable: true,
    propagou: true, prevenido: false,
    stopPropagation() { this.propagou = false; },
    preventDefault() { this.prevenido = true; } }, extras || {});
}

test('gesto no catálogo: passa posição sem vazar; vertical rola dentro', () => {
  const { ouvintes, movimentos } = montarSwipe();
  // Arrastar para a esquerda: próxima posição, nada propaga, sem rolar atrás.
  let e = eventoTouch(300, 400); ouvintes.touchstart.fn(e);
  assert.strictEqual(e.propagou, false, 'touchstart não vaza');
  e = eventoTouch(220, 405); ouvintes.touchmove.fn(e);
  assert.strictEqual(e.propagou, false, 'touchmove não vaza');
  assert.strictEqual(e.prevenido, true, 'horizontal não rola a cifra atrás');
  e = eventoTouch(180, 408); ouvintes.touchend.fn(e);
  assert.strictEqual(e.propagou, false, 'touchend não vaza');
  assert.deepStrictEqual(movimentos, [1], 'passou para a próxima posição');
  // Arrastar para a direita: posição anterior.
  ouvintes.touchstart.fn(eventoTouch(100, 400));
  ouvintes.touchend.fn(eventoTouch(220, 402));
  assert.deepStrictEqual(movimentos, [1, -1]);
  // Vertical: rola o catálogo, não passa posição nem previne.
  ouvintes.touchstart.fn(eventoTouch(200, 500));
  e = eventoTouch(205, 380); ouvintes.touchmove.fn(e);
  assert.strictEqual(e.prevenido, false, 'vertical é rolagem do catálogo');
  ouvintes.touchend.fn(eventoTouch(205, 300));
  assert.deepStrictEqual(movimentos, [1, -1], 'vertical não passa posição');
  // Botão dentro do catálogo: gesto não vira swipe de posição.
  const alvoBotao = { closest: sel => sel.includes('button') ? {} : null };
  ouvintes.touchstart.fn(eventoTouch(300, 400, { target: alvoBotao }));
  ouvintes.touchend.fn(eventoTouch(180, 400, { target: alvoBotao }));
  assert.deepStrictEqual(movimentos, [1, -1], 'botão não passa posição');
  // Pinça cancela.
  ouvintes.touchstart.fn(eventoTouch(300, 400));
  ouvintes.touchmove.fn(eventoTouch(200, 400,
    { touches: [{ clientX: 200, clientY: 400 }, { clientX: 260, clientY: 400 }] }));
  ouvintes.touchend.fn(eventoTouch(180, 400));
  assert.deepStrictEqual(movimentos, [1, -1], 'pinça não passa posição');
});

test('PC: arrastar com mouse passa posição sem vazar; toque não duplica', () => {
  const { ouvintes, movimentos } = montarSwipe();
  const mouse = (x, y) => eventoTouch(x, y, { pointerType: 'mouse', clientX: x, clientY: y });
  let e = mouse(300, 400); ouvintes.pointerdown.fn(e);
  assert.strictEqual(e.propagou, false);
  e = mouse(200, 403); ouvintes.pointermove.fn(e);
  assert.strictEqual(e.prevenido, true);
  ouvintes.pointerup.fn(mouse(180, 405));
  assert.deepStrictEqual(movimentos, [1], 'mouse passa a posição');
  // Pointer de toque é ignorado aqui (touch já tratou): sem duplicar.
  ouvintes.pointerdown.fn(eventoTouch(300, 400, { pointerType: 'touch', clientX: 300, clientY: 400 }));
  ouvintes.pointerup.fn(eventoTouch(180, 400, { pointerType: 'touch', clientX: 180, clientY: 400 }));
  assert.deepStrictEqual(movimentos, [1]);
});
