const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');

test('botão flutuante de repertório abaixo do controle de fonte, só no show', () => {
  assert.match(html, /id="perf-repertorio-btn"[^>]*onclick="toggleRepertorioShow\(\)"/);
  assert.match(html, /#perf-repertorio-btn \{\s+display:none; position:fixed; top:calc\(122px/);
  assert.match(html, /body\.performance-mode #perf-repertorio-btn \{ display:flex; \}/);
  // painel grande com fechar explícito e toque fora fecha
  assert.match(html, /id="perf-repertorio-overlay" onclick="if\(event\.target===this\)fecharRepertorioShow\(\)"/);
  assert.match(html, /class="rep-close"[^>]*onclick="fecharRepertorioShow\(\)"/);
  assert.match(html, /#perf-repertorio-painel \{[^}]*width:min\(460px/);
});

test('painel mostra ordem, atual destacada, próxima, tom/BPM; vazio elegante', () => {
  assert.match(html, /function _repertorioRender\(\)/);
  assert.match(html, /rep-selo-atual">Tocando</);
  assert.match(html, /rep-selo-proxima">A seguir</);
  assert.match(html, /'Tom: ' \+ _ve\(it\.tom\)/);
  assert.match(html, /it\.bpm \+ ' BPM'/);
  assert.match(html, /Nenhuma lista neste show/);
});

test('anfitrião reordena com setas; visitante só vê', () => {
  assert.match(html, /onclick="repertorioMover\(' \+ i \+ ',-1\)"/);
  assert.match(html, /onclick="repertorioMover\(' \+ i \+ ',1\)"/);
  const mover = html.slice(html.indexOf('function repertorioMover'), html.indexOf('// SWIPE touch'));
  assert.match(mover, /if \(isViewer\) return;/);
  assert.match(mover, /ev\.musicIds = showSetlist\.slice\(\)/);
  assert.match(mover, /salvarEventos\(\)/);
  assert.match(mover, /atualizarIndicador\(\)/);
  assert.match(mover, /broadcastEstado\(\)/);
  assert.match(mover, /_mostrarAlertaProxima\(\)/);
  const dados = html.slice(html.indexOf('function _repertorioDados'), html.indexOf('function _repertorioRender'));
  assert.match(dados, /editavel: false/);
  assert.match(dados, /editavel: !!\(showSetlist && showSetlist\.length\)/);
});

test('estado da sala leva repertório e visitante atualiza painel/A seguir', () => {
  assert.match(html, /repertorio: _getShowSongs\(\)\.length/);
  assert.match(html, /_proximaAnteriorSala !== _proximaNome/);
  assert.match(html, /if \(_repOv && _repOv\.classList\.contains\('show'\)\) _repertorioRender\(\)/);
});

test('reordenar troca posições e mantém a música atual (simulação)', () => {
  // Extrai a lógica pura de troca do repertorioMover e simula.
  let showSetlist = [10, 20, 30, 40];
  let showSetlistPos = 1; // tocando 20
  const curId = 20;
  function mover(pos, dir) {
    const destino = pos + dir;
    if (pos < 0 || pos >= showSetlist.length || destino < 0 || destino >= showSetlist.length) return;
    const tmp = showSetlist[pos];
    showSetlist[pos] = showSetlist[destino];
    showSetlist[destino] = tmp;
    showSetlistPos = showSetlist.indexOf(curId);
  }
  mover(3, -1); // 40 sobe para logo depois da atual
  assert.deepStrictEqual(showSetlist, [10, 20, 40, 30]);
  assert.strictEqual(showSetlistPos, 1);
  assert.strictEqual(showSetlist[showSetlistPos + 1], 40, 'A seguir reflete a nova ordem');
  mover(0, -1); mover(3, 1); // bordas não quebram
  assert.deepStrictEqual(showSetlist, [10, 20, 40, 30]);
});
