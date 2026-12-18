// Rebote, Limpar e puxar forte para editar — 2026-12-17.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function trecho(inicio, fim) {
  const i = html.indexOf(inicio); assert.ok(i > 0, inicio);
  const j = html.indexOf(fim, i); assert.ok(j > i, fim);
  return html.slice(i, j);
}

test('tela principal sem rebote horizontal nem transição elástica', () => {
  assert.match(html, /html, body \{[^}]*overscroll-behavior-x: none;/);
  assert.match(html, /\.main-layout \{ touch-action: pan-y pinch-zoom; overscroll-behavior-x: none;/);
  assert.match(html, /\.part-conteudo \{[^}]*touch-action: pan-y pinch-zoom;[^}]*transition: none;/s); assert.match(html, /\.song-part\.swipe-snap \.part-conteudo \{ transition: transform 0\.18s ease-out; \}/);
  assert.doesNotMatch(html, /\.song-part \{[^}]*cubic-bezier\(0\.34,1\.4,0\.64,1\)/s);
  assert.doesNotMatch(html, /\.song-part:focus-within \{\s+transform: translateY\(-2px\);/);
});

test('Limpar fica junto de Excluir, mesmo tamanho, sem excluir a seção', () => {
  assert.match(html, /\.part-acoes \{[^}]*width: 168px;/s);
  assert.match(html, /part-acao-limpar" tabindex="-1" onclick="_partLimpar\(this\)"[\s\S]*?Limpar<\/button>'\s+\+ '<button[^>]*part-acao-excluir/);
  assert.match(html, /\.part-acao-btn \{[^}]*flex: 1;/s);
  assert.match(html, /body\.viewer-mode \.part-opcoes-btn, body\.viewer-mode \.part-acoes \{ display: none !important; \}/);
});

test('Limpar apaga só os acordes, mantém título, rascunho e Desfazer', () => {
  const classes = new Set(['acoes-abertas']);
  const titulo = { value: 'REFRÃO' };
  const ta = { value: 'C · G · Am', style: {}, scrollHeight: 32 };
  const caixa = { setAttribute() {} };
  const botoes = [{ tabIndex: 0 }, { tabIndex: 0 }];
  const part = {
    isConnected: true,
    classList: {
      contains: c => classes.has(c),
      toggle(c, v) { v ? classes.add(c) : classes.delete(c); },
      add(c) { classes.add(c); }, remove(c) { classes.delete(c); }
    },
    querySelector: sel => sel === '.part-title-input' ? titulo
      : sel === '.chord-area' ? ta
      : sel === '.part-acoes' ? caixa : null,
    querySelectorAll: sel => sel.includes('.part-acoes ') ? botoes : []
  };
  let rascunhos = 0, desfazer = null, espelhos = 0;
  const ctx = {
    console, setTimeout, clearTimeout, isViewer: false, _emModoShow: () => false,
    document: { querySelectorAll: () => [part] },
    _cifraEspelhoSincronizar: () => { espelhos++; },
    _partesRascunho: () => { rascunhos++; },
    _partMostrarDesfazer: (nome, restaurar, acao) => { desfazer = { nome, restaurar, acao }; },
    showToast() {}
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function _partFecharAcoesEsquerda', '// Teclado sobe e cobre'), ctx);
  vm.runInContext(trecho('function _partLimpar', 'async function _partExcluir'), ctx);
  ctx._btn = { closest: () => part };
  vm.runInContext('_partLimpar(_btn)', ctx);
  assert.equal(ta.value, '');
  assert.equal(titulo.value, 'REFRÃO');
  assert.equal(classes.has('acoes-abertas'), false);
  assert.equal(rascunhos, 1);
  assert.equal(desfazer.acao, 'limpa');
  desfazer.restaurar();
  assert.equal(ta.value, 'C · G · Am');
  assert.equal(rascunhos, 2);
  assert.ok(espelhos >= 2);
});

test('puxar curto revela Editar/Duplicar; forte ou fundo edita na hora', () => {
  assert.match(html, /return Math\.max\(-\(limiteTotal \+ 48\), Math\.min\(limiteTotal \+ 48, base \+ dx\)\);/);
  assert.match(html, /swipe-editar-total', tx >= limiteTotal/);
  assert.match(html, /posicaoFinal >= _partSwipeExcluirLimite\(g\.part\) \|\|\s+\(dx >= 110 && g\.velocidadeX >= 0\.65 && Date\.now\(\) - g\.em0 < 450\)/);
  assert.match(html, /if \(_puxouForteEditar\) \{[\s\S]*?_partEntrarEdicao\(g\.part\);/);
  assert.match(html, /else if \(posicaoFinal >= 56\) \{\s+_partDefinirAcoesEsquerda\(g\.part, true\);/);
  assert.match(html, /posicaoFinal <= -_partSwipeExcluirLimite\(g\.part\)[\s\S]*?_partExcluir\(btnExcluir, true\);/);
});
