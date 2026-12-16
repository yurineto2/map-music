'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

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
      fontFamily: 'Monaco, monospace',
      paddingLeft: '0px', paddingRight: '0px', paddingTop: '0px',
      borderLeftWidth: '0px', borderRightWidth: '0px', borderTopWidth: '0px',
    }),
  };
  vm.createContext(ctx);
  vm.runInContext(html.slice(iniEh, fimEh), ctx);
  vm.runInContext(html.slice(ini, fim), ctx);
  return ctx;
}

// Fonte 20px monoespaçada: caractere = 12px, linha = 28px.
function cifra(valor, largura) {
  return {
    value: valor, scrollTop: 0, scrollLeft: 0,
    getBoundingClientRect: () => ({
      left: 100, top: 200, right: 100 + largura, bottom: 200 + 28 * 6,
      width: largura, height: 28 * 6,
    }),
  };
}
const xCol = (col) => 100 + col * 12 + 2;
const yLin = (lin) => 200 + lin * 28 + 4;

test('nota sob o dedo, sem cursor de edição', () => {
  const ctx = carregar();
  const ta = cifra('C G Am F', 400);
  assert.equal(ctx._acordeNaPosicao(ta, xCol(0), yLin(0)).nome, 'C');
  assert.equal(ctx._acordeNaPosicao(ta, xCol(4), yLin(0)).nome, 'Am');
  assert.equal(ctx._acordeNaPosicao(ta, xCol(5), yLin(0)).nome, 'Am');
  assert.equal(ctx._acordeNaPosicao(ta, xCol(7), yLin(0)).nome, 'F');
  // espaço longe de nota e linha vazia não abrem nada
  assert.equal(ctx._acordeNaPosicao(ta, xCol(20), yLin(0)), null);
  assert.equal(ctx._acordeNaPosicao(ta, xCol(0), yLin(3)), null);
});

test('segunda linha, inversão e acorde complexo', () => {
  const ctx = carregar();
  const ta = cifra('C G\nF#m7(11)/C# Bb', 400);
  assert.equal(ctx._acordeNaPosicao(ta, xCol(0), yLin(1)).nome, 'F#m7(11)/C#');
  assert.equal(ctx._acordeNaPosicao(ta, xCol(8), yLin(1)).nome, 'F#m7(11)/C#');
  assert.equal(ctx._acordeNaPosicao(ta, xCol(12), yLin(1)).nome, 'Bb');
});

test('quebra de linha visual por largura', () => {
  const ctx = carregar();
  // 60px = 5 caracteres por linha: "C G" / "Am F"
  const ta = cifra('C G Am F', 60);
  assert.equal(ctx._acordeNaPosicao(ta, xCol(2), yLin(0)).nome, 'G');
  assert.equal(ctx._acordeNaPosicao(ta, xCol(0), yLin(1)).nome, 'Am');
  assert.equal(ctx._acordeNaPosicao(ta, xCol(3), yLin(1)).nome, 'F');
});

test('progressão com hífen vale o acorde sob o dedo', () => {
  const ctx = carregar();
  const ta = cifra('C-G Am-F', 400);
  assert.equal(ctx._acordeNaPosicao(ta, xCol(0), yLin(0)).nome, 'C');
  assert.equal(ctx._acordeNaPosicao(ta, xCol(2), yLin(0)).nome, 'G');
  assert.equal(ctx._acordeNaPosicao(ta, xCol(7), yLin(0)).nome, 'F');
});

test('gesto: dedo manda, show/visitante alcança, mover cancela, toque não edita', () => {
  // nota calculada pela posição do toque, nunca pelo cursor
  assert.match(html, /var hit = _acordeNaPosicao\(ta, e\.clientX, e\.clientY, !emShow && !isViewer\);/);
  assert.match(html, /abrirMapaAcorde\(seg\.nome, seg\.estado\);/);
  assert.doesNotMatch(html, /var nome = _acordeNoCursor\(ta\);/);
  // show/visitante: toque cai na seção (pointer-events:none) e acha a cifra
  assert.match(html, /var part = e\.target\.closest\('#notes-grid \.song-part'\);/);
  assert.match(html, /if \(part\) ta = part\.querySelector\('\.chord-area'\);/);
  // segurar 450ms (antes do menu do sistema); mover de verdade cancela
  // (tolerância de jitter do tablet: vertical >14 ou total >22)
  assert.match(html, /_cifraSegurandoAbrir\(seg\); \}, 450\);/);
  assert.match(html, /Math\.hypot\(dx, dy\) > 22/);
  // segurar a nota não arrasta a seção
  assert.match(html, /_partGesto\.semArrastar = true;/);
  // nota sob o dedo: fora de edição a cifra nem recebe o toque
  // (pointer-events:none), editando preventDefault + trava aos 280ms
  // desarmam seleção/menu do sistema; toque só foca já editando.
  // Show/visitante NÃO previne: cancelava o arrastar vertical dele.
  assert.match(html, /body:not\(\.performance-mode\):not\(\.viewer-mode\) \.song-part \.chord-area:not\(:focus\) \{\s*pointer-events: none;/);
  assert.match(html, /if \(editandoEsta\) e\.preventDefault\(\);/);
  assert.match(html, /seg\.travaTimer = setTimeout\(function\(\) \{[\s\S]*?\}, 280\);/);
  assert.match(html, /\.song-part \.chord-area, \.song-part \.part-title-input \{[^}]*-webkit-touch-callout: none !important;[^}]*user-select: none !important;/s);
  assert.match(html, /el\.classList\.contains\('chord-area'\)\) return false;/);
  assert.match(html, /if \(_cifraSegurando && _cifraSegurando\.nome\) \{[\s\S]*?_cifraSegurandoAbrir\(_cifraSegurando\);/);
  assert.match(html, /seg\.ta\.focus\(\{ preventScroll: true \}\);/);
  assert.match(html, /seg\.ta\.setSelectionRange\(seg\.indice, seg\.indice\)/);
  // show/visitante nunca edita no toque
  assert.match(html, /if \(seg\.preveniu && seg\.secaoEditando && !seg\.emShow && !isViewer &&/);
  // estado capturado antes do toque e restaurado ao fechar (sem teclado)
  assert.match(html, /estado: \(typeof _estadoEdicaoCapturar === 'function' \? _estadoEdicaoCapturar\(\) : null\)/);
  assert.match(html, /if \(!seg\.editandoEsta && document\.activeElement === seg\.ta\) seg\.ta\.blur\(\);/);
});
