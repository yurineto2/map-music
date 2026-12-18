'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// Reproduz a cifra real: fonte 20px, caractere 12px, espaço apertado
// pelo word-spacing -0.42em (= -8.4px, espaço visual de 3.6px) e ponto
// do espelho com 1ch/1.35 (= 8.89px). Antes da correção o cálculo
// ignorava isso e o dedo no meio/direita caía no separador ou na nota
// errada: pressionar no Show não abria o catálogo.
function carregar() {
  const ini = html.indexOf('function _acordeNoIndice(val, indice)');
  const fim = html.indexOf('// Toque curto na sugestão insere', ini);
  assert.ok(ini > 0 && fim > ini, 'funções de acorde por posição encontradas');
  const iniEh = html.indexOf('function ehAcorde(tk)');
  const fimEh = html.indexOf('function escapeHtml(', iniEh);
  const ctx = {
    console,
    document: { createElement: () => ({}) }, // sem canvas: reserva 0.6em
    getComputedStyle: () => ({
      fontSize: '20px', lineHeight: '28px', fontWeight: '700',
      fontFamily: 'Monaco, monospace', wordSpacing: '-8.4px',
      paddingLeft: '0px', paddingRight: '0px', paddingTop: '0px',
      borderLeftWidth: '0px', borderRightWidth: '0px', borderTopWidth: '0px',
    }),
  };
  vm.createContext(ctx);
  vm.runInContext(html.slice(iniEh, fimEh), ctx);
  vm.runInContext(html.slice(ini, fim), ctx);
  return ctx;
}

function cifra(valor, largura) {
  return {
    value: valor, scrollTop: 0, scrollLeft: 0,
    getBoundingClientRect: () => ({
      left: 100, top: 200, right: 100 + largura, bottom: 200 + 28 * 6,
      width: largura, height: 28 * 6,
    }),
  };
}
// Posição visual (x) do início de cada caractere, como o espelho pinta.
function xVisual(valor, indice) {
  let x = 100;
  for (let j = 0; j < indice; j++) {
    const ch = valor[j];
    x += ch === ' ' ? 3.6 : (ch === '·' || ch === '•') ? 12 / 1.35 : 12;
  }
  return x;
}
const yLin = (lin) => 200 + lin * 28 + 4;

test('pressionar abre a nota certa na esquerda, no meio e na direita', () => {
  const ctx = carregar();
  const val = 'C · G · Am · F · G7M/D';
  const ta = cifra(val, 500);
  const dedo = (trecho, desloc) =>
    ctx._acordeNaPosicao(ta, xVisual(val, val.indexOf(trecho)) + desloc, yLin(0));
  assert.equal(dedo('C', 6).nome, 'C');
  assert.equal(dedo('G ·', 6).nome, 'G');
  assert.equal(dedo('Am', 12).nome, 'Am');
  assert.equal(dedo('F', 6).nome, 'F');
  // O exemplo do relato: G7M/D existe e tem que abrir no meio/direita.
  assert.equal(dedo('G7M/D', 6).nome, 'G7M/D');
  assert.equal(dedo('G7M/D', 30).nome, 'G7M/D');
  assert.equal(dedo('G7M/D', 54).nome, 'G7M/D');
});

test('dedo no separador vale a nota vizinha mais perto', () => {
  const ctx = carregar();
  const val = 'C · G · Am · F';
  const ta = cifra(val, 500);
  // Ponto entre Am e F: metade esquerda abre Am, metade direita abre F.
  const xPonto = xVisual(val, val.lastIndexOf('·'));
  assert.equal(ctx._acordeNaPosicao(ta, xPonto + 1, yLin(0)).nome, 'Am');
  assert.equal(ctx._acordeNaPosicao(ta, xPonto + 8, yLin(0)).nome, 'F');
  // Área vazia longe da última nota não abre nada.
  assert.equal(ctx._acordeNaPosicao(ta, xVisual(val, val.length) + 60, yLin(0)), null);
});

test('segunda linha e quebra visual com espaços apertados', () => {
  const ctx = carregar();
  const val = 'C · G · Am\nF · G7M/D · Bb';
  const ta = cifra(val, 500);
  const linha2 = val.indexOf('F ·');
  assert.equal(
    ctx._acordeNaPosicao(ta, xVisual(val, val.indexOf('G7M/D')) -
      xVisual(val, linha2) + 100 + 20, yLin(1)).nome, 'G7M/D');
  // Largura curta: a quebra suave usa a largura visual (espaço
  // apertado cabe mais), e a nota da linha de baixo continua achável.
  const val2 = 'C · G · Am · F';
  const ta2 = cifra(val2, 90);
  const hit = ctx._acordeNaPosicao(ta2, 106, yLin(1));
  assert.ok(hit && hit.nome, 'nota na segunda linha visual encontrada');
});

test('gesto do Show preservado: segurar abre, catálogo não vaza', () => {
  assert.match(html, /var hit = _acordeNaPosicao\(ta, e\.clientX, e\.clientY, !emShow && !isViewer\);/);
  assert.match(html, /seg\.timer = setTimeout\(function\(\) \{ _cifraSegurandoAbrir\(seg\); \}, 450\);/);
  assert.match(html, /Math\.hypot\(dx, dy\) > 22/);
  // Isolamento do catálogo aberto no Show (PR #166) intacto.
  assert.match(html, /catalogo|mapa-nota-popup/);
});
