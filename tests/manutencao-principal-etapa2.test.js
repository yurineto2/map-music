// Manutenção geral — etapa 2 (tela principal/seções/gestos), 2026-12-15.
// Causas: seletor antigo escondia o +PARTE do visitante (botão morto
// visível), clique direito fora de nota abria catálogo vazio, segundo
// dedo (pinça) podia virar swipe/arrastar/troca de música, alvos de
// toque pequenos na toolbar/opções e lista lateral escondida morta
// sendo remontada a cada gravação.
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

test('toolbar principal: TOM compacto, vizinhos de 44px, type e rótulos', () => {
  assert.match(html, /<button type="button" class="tom-btn" onclick="transposeAll\(-1\)" aria-label="Diminuir tom"/);
  assert.match(html, /<button type="button" class="tom-btn" onclick="transposeAll\(1\)" aria-label="Aumentar tom"/);
  assert.match(html, /\.tom-btn \{ width:40px; height:40px; min-width:40px;/);
  assert.match(html, /#btn-adicionar-parte \{ width:48px; height:48px;/);
  assert.match(html, /id="metro-fab-btn"[^>]*width:44px;height:44px;min-width:44px/);
  assert.match(html, /<button type="button" class="btn-save-vitro" id="btn-save-vitro" onclick="saveSong\(\)">/);
  assert.match(html, /\.part-opcoes-btn \{\s+position: absolute; top: 4px; right: 4px; z-index: 2;\s+width: 44px; height: 44px;/);
  assert.match(html, /#part-undo-toast button \{[^}]*min-height: 44px;/);
});

test('visitante: sem TOM nem +PARTE mortos na tela', () => {
  assert.match(html, /body\.viewer-mode \.toolbar-central \.tool-group,\s+body\.viewer-mode #btn-adicionar-parte,[\s\S]{0,60}?display:none !important; \}/);
  assert.doesNotMatch(html, /button\[onclick="addPart\(\)"\]/);
});

test('edição não vaza para show/visitante (helpers reais)', () => {
  const chamadas = [];
  const ctx = {
    isViewer: false,
    _emModoShow: () => true,
    addPart: () => chamadas.push('add'),
    _markDirty: () => chamadas.push('dirty'),
    broadcastEstado: () => chamadas.push('broadcast'),
    showToast: () => chamadas.push('toast'),
    _cifraEspelhoSincronizar: () => {},
    // Pad por música (2026-12-18): transpor desloca o pad (rascunho).
    _padTomEfetivo: () => ctx._padTomTeste || '',
    _PAD_TOM_NOTAS: ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],
    _padTomRascunho: null, _padPlaySincronizar: () => chamadas.push('pad-sync'),
    _transposicaoRascunho: null, _tomOriginalRascunho: null,
    _transposicaoEfetiva: () => ctx._transposicaoRascunho || 0,
    _transposicaoValida: v => Math.round(Number(v) || 0),
    _tomOriginalEfetivo: () => 'C', _tomOriginalSincronizarBadge: () => {},
    atualizarIndicador: () => chamadas.push('indicador'),
    document: { querySelectorAll: () => { chamadas.push('query'); return []; }, getElementById: () => ({ innerText: '0' }) },
  };
  vm.createContext(ctx);
  vm.runInContext(
    trecho('function adicionarParte()', 'function addPart(') +
    trecho('function transposeAll(dir)', '// ─── LAYOUT DAS SEÇÕES') +
    trecho('function saveSong()', 'function _markDirty()'),
    ctx);
  vm.runInContext('adicionarParte(); transposeAll(1); saveSong();', ctx);
  assert.deepStrictEqual(chamadas, [], 'show não adiciona, não transpor, não salva');

  // Fora do show, transpor funciona de verdade (acorde + inversão).
  const area = { value: 'C G/B Am', style: {}, scrollHeight: 40 };
  ctx._emModoShow = () => false;
  ctx.document = {
    querySelectorAll: () => [area],
    getElementById: () => ({ innerText: '0' }),
  };
  ctx._padTomTeste = 'C';
  vm.runInContext('transposeAll(2);', ctx);
  assert.strictEqual(area.value, 'D A/C# Bm');
  assert.strictEqual(ctx._padTomRascunho, 'D', 'pad acompanha +2 como rascunho');
  assert.ok(chamadas.includes('dirty'), 'transpor marca rascunho');
});

test('catálogo: fora de nota não abre vazio; na nota abre', () => {
  const abertas = [];
  const ctx = {
    _cifraSegurando: null,
    _partGesto: null,
    document: { addEventListener() {}, removeEventListener() {}, activeElement: null },
    abrirMapaAcorde: nome => abertas.push(nome),
    setTimeout, clearTimeout,
  };
  vm.createContext(ctx);
  vm.runInContext(
    trecho('function _cifraSegurandoDestravar(seg)', "document.addEventListener('pointerdown', function(e) {\n  if (!e.isPrimary) {"),
    ctx);
  const ta = { readOnly: false, setSelectionRange() {}, blur() {} };
  vm.runInContext(
    "_cifraSegurando = { nome: null, indice: 0, ta: null }; _cifraSegurandoAbrir(_cifraSegurando);", ctx);
  assert.deepStrictEqual(abertas, [], 'nome null não abre catálogo');
  ctx._ta = ta;
  vm.runInContext(
    "_cifraSegurando = { nome: 'C', indice: 0, ta: _ta, estado: null, editandoEsta: true }; _cifraSegurandoAbrir(_cifraSegurando);", ctx);
  assert.deepStrictEqual(abertas, ['C']);
  assert.match(html, /if \(_cifraSegurando && _cifraSegurando\.nome\) \{/);
});

test('multitoque/pinça não vira gesto; teclado do show ignora campo', () => {
  assert.match(html, /cab\.addEventListener\('pointerdown', function\(e\) \{\s+if \(!e\.isPrimary\) \{ inicio = null; return; \}/);
  assert.match(html, /Segundo dedo \(pinça\): cancela gesto em curso sem excluir\/mover/);
  assert.match(html, /if \(e\.touches\.length !== 1\) \{ touchStartX = null; touchStartAlvo = null; return; \}/);
  assert.match(html, /if \(touchStartX === null \|\| e\.changedTouches\.length !== 1\) return;/);
  assert.match(html, /_showGestoBloqueado\(_alvoTecla\)/);
});

test('lixo removido: lista lateral escondida e CSS morto', () => {
  for (const morto of ['renderSetlist', 'function deleteSong(', 'function toggleFavorite',
    'id="song-list"', 'id="song-count"', '.song-item', '.fav-star', 'drag-over-up']) {
    assert.ok(!html.includes(morto), morto + ' ainda existe');
  }
});

test('auditoria: handlers da tela principal apontam para funções existentes', () => {
  const definidas = new Set([...html.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]));
  for (const m of html.matchAll(/window\.([A-Za-z_$][\w$]*)\s*=/g)) definidas.add(m[1]);
  const principal = [
    'transposeAll', 'adicionarParte', 'toggleMetroFab', 'navegarMusicaTitulo',
    'saveSong', 'toggleConfigCifra', 'fecharConfigCifra', '_tituloFontAjustar',
    '_cifraFontAjustar', 'definirLayoutSecoes', 'salvarCifraDaSala',
    'resetSection', 'togglePerf', '_partExcluir',
    '_partAlternarAcoes', 'onChordInput', 'adj', 'metroSetCompasso',
    'metroSetSub', 'metroToggleSoundMenu', 'metroSetSound',
    'metroToggleFlash', 'metroToggleAccel', 'togglePlay', 'bpmMicSearch',
  ];
  for (const nome of principal) assert.ok(definidas.has(nome), nome + ' não existe');
});
