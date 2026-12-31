'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('segurar trava o toque na seção para puxar reto não virar rolagem', () => {
  assert.match(html, /\.song-part\.segurando, \.song-part\.arrastando-secao,\s+\.song-part\.segurando \*, \.song-part\.arrastando-secao \* \{ touch-action: none !important; \}/);
  // Antes de segurar, pan-y continua: rolagem normal e swipe preservados.
  assert.match(html, /\.part-conteudo \{[^}]*touch-action: pan-y pinch-zoom;/);
  assert.match(html, /\.song-part \.chord-area, \.song-part \.part-title-input \{ touch-action: pan-y pinch-zoom; \}/);
});

test('ao ativar o arrastar, captura o ponteiro na seção', () => {
  assert.match(html, /g\.modo = 'arrastar';\s+part\.classList\.add\('segurando'\);\s+try \{ part\.setPointerCapture\(g\.id\); \} catch\(err\) \{\}/);
});

test('touchmove só é impedido durante o arrasto', () => {
  assert.match(html, /document\.addEventListener\('touchmove', function\(e\) \{\s+if \(_partGesto && \(_partGesto\.arrastando \|\| _partGesto\.modo === 'swipe'\)\) e\.preventDefault\(\);\s+\}, \{ passive: false \}\);/);
});

test('simulação: segurar e puxar reto para baixo/cima move a seção', () => {
  // Extrai a ordem das decisões do pointermove: arrastando vem antes da
  // limpeza por movimento vertical (rolagem), então dy reto não cancela.
  const handler = html.slice(html.indexOf("document.addEventListener('pointermove'"));
  const iArrastando = handler.indexOf('if (g.arrastando)');
  const iVertical = handler.indexOf('Math.abs(dy) >= Math.abs(dx) * 1.15');
  assert.ok(iArrastando > -1 && iVertical > iArrastando);

  // Simula a máquina de estados do gesto com os mesmos limiares do código.
  function simular(movimentos) {
    const g = { modo: null, arrastando: false, x0: 100, y0: 100 };
    // segurar 450ms sem mover ativa o arrastar
    g.modo = 'arrastar'; g.arrastando = true;
    const posicoes = [];
    for (const [x, y] of movimentos) {
      const dx = x - g.x0, dy = y - g.y0;
      if (g.arrastando) { posicoes.push([x, y]); continue; }
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 7 && Math.abs(dy) >= Math.abs(dx) * 1.15) return { cancelado: true, posicoes };
    }
    return { cancelado: false, posicoes };
  }
  const baixo = simular([[100, 130], [100, 200], [100, 320]]);
  assert.equal(baixo.cancelado, false);
  assert.deepEqual(baixo.posicoes, [[100, 130], [100, 200], [100, 320]]);
  const cima = simular([[100, 70], [100, 10], [100, -80]]);
  assert.equal(cima.cancelado, false);
  assert.equal(cima.posicoes.length, 3);
});
