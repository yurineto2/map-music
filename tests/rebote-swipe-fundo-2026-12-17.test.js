// Rebote que ainda ficou — auditoria funda do swipe da seção.
// Neto testou após PR #149/#150 e o rebote continuou no aparelho.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function ctxSwipe() {
  const ctx = { console, _partSwipeExcluirLimite: () => 260 };
  vm.createContext(ctx);
  const i = html.indexOf('function _partSwipeBaseAtual');
  const j = html.indexOf("document.addEventListener('pointermove'", i);
  assert.ok(i >= 0 && j > i);
  vm.runInContext(html.slice(i, j), ctx);
  return ctx;
}

test('trajetória 1:1 dos dois lados, sem ficar atrás do dedo', () => {
  const ctx = ctxSwipe();
  const tx = (g, dx) => vm.runInContext(
    `_partSwipeTx(${JSON.stringify(g)}, ${dx})`, ctx);
  for (const dx of [0, 4, 8, 20, 56, 120, 168, 220]) {
    assert.equal(tx({}, dx), dx, 'direita dx=' + dx);
    assert.equal(tx({}, -dx), -dx, 'esquerda dx=' + -dx);
  }
  // Pegar a seção no meio do encaixe: base visual real, sem salto.
  assert.equal(tx({ base: 84 }, 0), 84);
  assert.equal(tx({ base: 84 }, -84), 0);
  assert.equal(tx({ base: -60 }, 60), 0);
  // Teto do puxar forte continua existindo.
  assert.equal(tx({}, 999), 308);
  assert.equal(tx({}, -999), -308);
});

test('base atual lê a posição visual real da seção', () => {
  const ctx = ctxSwipe();
  ctx.getComputedStyle = () => ({ transform: 'matrix(1, 0, 0, 1, 73.5, 0)' });
  ctx._part = {
    classList: { contains: () => false },
    querySelector: () => ({}),
  };
  assert.equal(vm.runInContext('_partSwipeBaseAtual(_part)', ctx), 73.5);
  ctx.getComputedStyle = () => ({ transform: 'none' });
  ctx._part.classList.contains = c => c === 'acoes-abertas';
  assert.equal(vm.runInContext('_partSwipeBaseAtual(_part)', ctx), -168);
});

test('transição só no encaixe ao soltar, nunca durante o arrasto', () => {
  assert.match(html, /\.part-conteudo \{[^}]*transition: none;/s);
  assert.match(html, /\.song-part\.swipe-snap \.part-conteudo \{ transition: transform 0\.18s ease-out; \}/);
  assert.match(html, /\.song-part\.gesto-ativo \.part-conteudo \{ transition: none; will-change: transform; \}/);
  // Soltar e cancelar encaixam suave; pinch também.
  assert.match(html, /_partSwipeSnap\(g\.part\); \/\/ encaixe suave ao soltar, sem rebote/);
  assert.match(html, /g\.modo === 'swipe' && cancelar[\s\S]*?_partSwipeSnap\(g\.part\);/);
});

test('sem blur nem reordenar no meio do puxar devagar', () => {
  const ini = html.indexOf("if (Math.abs(dx) > Math.abs(dy) * 1.15)");
  const bloco = html.slice(ini, ini + 700);
  assert.doesNotMatch(bloco, /activeElement\.blur/);
  assert.match(html, /Math\.hypot\(g\.x - g\.x0, g\.y - g\.y0\) > 6\) return;/);
  assert.match(html, /_partGesto && _partGesto\.modo === 'swipe'\) return;/);
  // Navegador não rouba o swipe no meio (pointercancel = volta elástica).
  assert.match(html, /_partGesto\.arrastando \|\| _partGesto\.modo === 'swipe'\)\) e\.preventDefault\(\)/);
  // Eixo trava cedo, dos dois lados.
  assert.match(html, /Math\.max\(Math\.abs\(dx\), Math\.abs\(dy\)\) > 7/);
});
