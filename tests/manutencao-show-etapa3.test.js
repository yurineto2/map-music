// Manutenção geral — etapa 3 (Modo Show), 2026-12-15.
// Causas: swipe global trocava música ao arrastar slider/painel/título,
// setas do teclado navegavam atrás de painel/slider, Escape fechava o
// show em vez do painel, painéis vazavam ao entrar/sair, frase com
// apóstrofo quebrava o onclick, repertório da biblioteca vinha vazio e
// havia handler duplicado do slider + CSS/funções mortas.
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
function el(display = 'none') {
  return {
    style: { display },
    classList: {
      _s: new Set(),
      contains(c) { return this._s.has(c); },
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, v) { v ? this._s.add(c) : this._s.delete(c); },
    },
    setAttribute() {}, remove() { this.removido = true; },
  };
}

test('gestos do show: painel/controle/título não troca música; cifra troca', () => {
  const els = {
    'perf-repertorio-overlay': el(), 'frases-prontas-painel': el(),
    'modal-editar-frases': el(), 'sala-painel': el(), 'biblioteca-overlay': el(),
  };
  const ctx = {
    _tpAberto: false,
    document: { getElementById: id => els[id] || null },
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function _fecharPaineisShow(exceto)', 'function togglePerf()'), ctx);
  const alvo = sel => ({ closest: q => (q.includes(sel) ? {} : null) });
  assert.strictEqual(vm.runInContext('_showGestoBloqueado(null)', ctx), false);
  ctx._alvo = alvo('button');
  assert.strictEqual(vm.runInContext('_showGestoBloqueado(_alvo)', ctx), true, 'botão/slider');
  ctx._alvo = alvo('#cifra-cabecalho');
  assert.strictEqual(vm.runInContext('_showGestoBloqueado(_alvo)', ctx), true, 'título tem gesto próprio, sem troca dupla');
  ctx._tpAberto = true;
  assert.strictEqual(vm.runInContext('_showGestoBloqueado(null)', ctx), true, 'config aberta bloqueia swipe/setas');
  assert.match(html, /if \(_showGestoBloqueado\(touchStartAlvo\) \|\| _showGestoBloqueado\(e\.target\)\) return;/);
  assert.match(html, /if \(_showGestoBloqueado\(_alvoTecla\)\) return;/);
  assert.match(html, /if \(_showPainelAberto\(\)\) \{ _fecharPaineisShow\(\); return; \}/);
});

test('painéis exclusivos e sem vazamento ao entrar/sair do show', () => {
  assert.match(html, /function _ativarModoShow\(\) \{\s+_fecharPaineisShow\(\);/);
  assert.match(html, /try \{ _fecharPaineisShow\(\); \} catch\(e\) \{\} \/\/ config\/repertório\/frases\/sala não vazam/);
  assert.match(html, /function toggleTeleprompter\(\) \{ if \(!_tpAberto\) _fecharOutrosPaineis\('teleprompter'\);/);
  assert.match(html, /if \(!_frasesPainelAberto\) _fecharOutrosPaineis\('frases'\);/);
  assert.match(html, /_fecharOutrosPaineis\('repertorio'\);/);
  assert.match(html, /_fecharOutrosPaineis\('sala-painel'\);/);
});

test('repertório: biblioteca lista (leitura), evento move, tela atual vazia', () => {
  const songs = [
    { id: 1, name: 'Um', artista: 'A', bpm: 70, tom: 'C' },
    { id: 2, name: 'Dois', artista: 'B', bpm: 80, tom: 'D' },
  ];
  const ctx = {
    isViewer: false, songs, currentSongIndex: 0,
    showSetlist: null, window: {},
    _getShowSongs: () => songs,
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function _repertorioDados()', 'function _repertorioRender()'), ctx);
  let dados = vm.runInContext('_repertorioDados()', ctx);
  assert.strictEqual(dados.itens.length, 2, 'biblioteca aparece no repertório');
  assert.strictEqual(dados.editavel, false, 'biblioteca não reorganiza por aqui');
  assert.strictEqual(dados.posAtual, 0);
  ctx.showSetlist = [1, 2];
  dados = vm.runInContext('_repertorioDados()', ctx);
  assert.strictEqual(dados.editavel, true, 'evento reorganiza');
  ctx._getShowSongs = () => [];
  dados = vm.runInContext('_repertorioDados()', ctx);
  assert.strictEqual(dados.itens.length, 0, 'tela atual sem lista inventada');
  assert.match(html, /repertorio: _getShowSongs\(\)\.length/);
});

test('frases: índice (apóstrofo seguro), alvos de 44px e aria', () => {
  assert.match(html, /onclick="_fraseEnviarIndice\(' \+ i \+ '\)"/);
  assert.ok(!html.includes("enviarFrasePronta(\\'' + _ve(f)"), 'onclick com texto da frase quebrou');
  const enviadas = [];
  const ctx = {
    _frasesCarregar: () => ["Vamos d'água", 'Parar'],
    enviarFrasePronta: f => enviadas.push(f),
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function _fraseEnviarIndice(idx)', 'function enviarFrasePronta(frase)'), ctx);
  vm.runInContext('_fraseEnviarIndice(0); _fraseEnviarIndice(9);', ctx);
  assert.deepStrictEqual(enviadas, ["Vamos d'água"]);
  assert.match(html, /id="frases-toggle-btn" aria-label="Abrir avisos do show" aria-expanded="false"/);
  assert.match(html, /abrirEditarFrases\(\)"[^>]*min-width:44px;min-height:44px/);
  assert.match(html, /fecharEditarFrases\(\)" aria-label="Fechar edição de frases"[^>]*width:44px;height:44px/);
  assert.match(html, /removerFrasePronta\(' \+ i \+ '\)" aria-label="Remover frase[^>]*min-width:44px;min-height:44px/);
  assert.match(html, /id="frases-nova-input"[^>]*min-height:44px[^>]*font-size:16px/);
});

test('rolagem pessoal: um handler só, sem transmitir; adj só no show', () => {
  assert.ok(!html.includes('scrollSlider.oninput'), 'handler duplicado do slider');
  assert.match(html, /oninput="_marcarRolagemLocal\(\);document\.getElementById\('scroll-speed-val'\)/);
  const chamadas = [];
  const slider = { value: '10' };
  const ctx = {
    _emModoShow: () => false,
    _marcarRolagemLocal: () => chamadas.push('marca'),
    _setScroll: v => chamadas.push(v),
    document: { getElementById: id => id === 'scroll-speed' ? slider : { innerText: '' } },
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function scrollAdj(dir)', 'function stopScroll()'), ctx);
  vm.runInContext('scrollAdj(1);', ctx);
  assert.deepStrictEqual(chamadas, [], 'fora do show não religa rolagem');
  ctx._emModoShow = () => true;
  vm.runInContext('scrollAdj(1);', ctx);
  assert.deepStrictEqual(chamadas, ['marca', 11]);
});

test('botões do show: type/aria e confirmação de saída com alvo grande', () => {
  assert.match(html, /<button type="button" class="perf-font-btn" onclick="perfFontAjustar\(-2\)"[^>]*aria-label="Diminuir fonte da cifra">/);
  assert.match(html, /<button type="button" class="perf-font-btn" onclick="perfFontAjustar\(\+2\)"[^>]*aria-label="Aumentar fonte da cifra">/);
  assert.match(html, /id="mode-show-btn"[\s\S]{0,120}aria-pressed="false"/);
  assert.match(html, /btnNao\.type = 'button';\s+btnNao\.style\.cssText = 'flex:1;min-height:48px;/);
  assert.match(html, /btnSim\.type = 'button';\s+btnSim\.style\.cssText = 'flex:2;min-height:48px;/);
});

test('lixo removido e handlers do show existentes', () => {
  for (const morto of ['.scroll-controls', '_previewFontePartes', '_previewFonteShow']) {
    assert.ok(!html.includes(morto), morto + ' ainda existe');
  }
  const definidas = new Set([...html.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]));
  for (const m of html.matchAll(/window\.([A-Za-z_$][\w$]*)\s*=/g)) definidas.add(m[1]);
  const show = [
    'togglePerf', 'toggleTeleprompter', 'fecharTeleprompter', 'stopScroll',
    'scrollAdj', '_marcarRolagemLocal', '_setScroll', '_tituloFontAjustar',
    'perfFontAjustar', 'definirLayoutSecoes', 'salvarCifraDaSala',
    'toggleRepertorioShow', 'fecharRepertorioShow', 'repertorioMover',
    'toggleFrasesProntas', 'abrirEditarFrases', 'fecharEditarFrases',
    'adicionarFrasePronta', 'removerFrasePronta', '_fraseEnviarIndice',
    'navegarSetlist', '_salaPainelToggle',
  ];
  for (const nome of show) assert.ok(definidas.has(nome), nome + ' não existe');
});
