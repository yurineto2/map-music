'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function carregar(noShow) {
  const inicio = html.indexOf('function _emModoShow()');
  const fim = html.indexOf('// Para a rolagem e zera os controles', inicio);
  assert.ok(inicio > 0 && fim > inicio, 'helpers de rolagem do show encontrados');
  const layout = { scrollTop: 0 };
  const janela = { y: 0, scrollBy(dx, dy) { this.y += dy; }, scrollTo(x, y) { this.y = y; } };
  const ctx = {
    window: janela,
    document: {
      getElementById: () => ({ classList: { contains: (c) => noShow && c === 'performance-mode' } }),
      querySelector: (sel) => (sel === '.main-layout' ? layout : null),
    },
  };
  vm.createContext(ctx);
  vm.runInContext('let _scrollPos = null; let _scrollBaseAplicada = null;\n' + html.slice(inicio, fim), ctx);
  return { ctx, layout, janela };
}

test('show tem contêiner de rolagem próprio, independente do documento', () => {
  assert.match(html, /body\.performance-mode \.main-layout \{[\s\S]*?position: fixed; inset: 0;[\s\S]*?overflow-y: auto; overflow-x: hidden;[\s\S]*?-webkit-overflow-scrolling: touch;[\s\S]*?overscroll-behavior: contain;[\s\S]*?touch-action: pan-y;/);
  assert.match(html, /body\.performance-mode \{ overflow: hidden; \}/);
  // gesto vertical sobre a cifra: pan-y em toda a cadeia da seção
  assert.match(html, /body\.performance-mode \.notes-section,\nbody\.performance-mode \.section-grid,\nbody\.performance-mode \.song-part,\nbody\.performance-mode \.part-conteudo \{ touch-action: pan-y; \}/);
});

test('simulação: gesto vertical no show move o contêiner para baixo e para cima', () => {
  const { ctx, layout, janela } = carregar(true);
  // dedo arrasta para cima (conteúdo desce): rolagem avança
  ctx._showRolar(300);
  assert.equal(layout.scrollTop, 300);
  assert.equal(janela.y, 0, 'janela não é o alvo no show');
  // dedo arrasta para baixo: volta
  ctx._showRolar(-180);
  assert.equal(layout.scrollTop, 120);
  // trocar de música / entrar no show: topo
  ctx._showRolarParaTopo();
  assert.equal(layout.scrollTop, 0);
});

test('fora do show a rolagem continua sendo a da janela', () => {
  const { ctx, layout, janela } = carregar(false);
  ctx._showRolar(200);
  assert.equal(janela.y, 200);
  assert.equal(layout.scrollTop, 0);
});

test('automática e arrastar seção rolam o mesmo contêiner; automática nasce parada', () => {
  // automática subpixel: posição fracionária aplicada a cada quadro, sem esperar 1px inteiro
  assert.doesNotMatch(html, /px >= 1/);
  assert.match(html, /_scrollPos \+= pxPorSegundo \* \(dt \/ 1000\);/);
  assert.match(html, /if \(passo\) \{ _showRolar\(passo\); _partArrastarMover\(_partGesto\); \}/);
  assert.doesNotMatch(html, /window\.scrollBy\(0, px\)/);
  assert.match(html, /_rolagemParar\(\); \/\/ show começa com a rolagem desativada/);
});

test('show é só tocar: sem swipe excluir, sem arrastar, sem opções de seção', () => {
  assert.match(html, /body\.performance-mode \.song-part \.part-opcoes-btn,\nbody\.performance-mode \.song-part \.part-acoes \{ display: none !important; \}/);
  assert.match(html, /if \(!grid \|\| isViewer \|\| _partGesto \|\| _emModoShow\(\)\) return;/);
  assert.match(html, /function _partAlternarAcoes\(btn\) \{\s+if \(isViewer \|\| _emModoShow\(\)\) return;/);
  assert.match(html, /async function _partExcluir\(btn, direto\) \{\s+if \(isViewer \|\| _emModoShow\(\)\) return;/);
  // entrar no show fecha qualquer ação aberta
  assert.match(html, /function _prepararRolagemManualShow\(\) \{[\s\S]*?_partFecharAcoes\(null\); _partGestoLimpar\(\);/);
});
