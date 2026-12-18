// Editar e Duplicar ao arrastar para a direita — 2026-12-16.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function trecho(inicio, fim) {
  const i = html.indexOf(inicio); assert.ok(i > 0, inicio);
  const j = html.indexOf(fim, i); assert.ok(j > i, fim);
  return html.slice(i, j);
}

test('arrastar p/ direita revela Editar/Duplicar tocáveis; sem Duplicar na edição', () => {
  assert.match(html, /\.part-acoes-esquerda \{[^}]*width: 168px/s);
  assert.match(html, /\.song-part\.acoes-esquerda-abertas \.part-conteudo \{ transform: translateX\(168px\); \}/);
  assert.match(html, /class="part-acao-btn part-acao-editar" tabindex="-1" onclick="_partEditarAcao\(this\)"[\s\S]*?Editar<\/button>/);
  assert.match(html, /class="part-acao-btn part-acao-duplicar" tabindex="-1" onclick="_partDuplicar\(this\)"[\s\S]*?Duplicar<\/button>/);
  assert.doesNotMatch(html, /part-duplicar-btn|part-editar-fundo/);
  assert.match(html, /body\.viewer-mode \.part-acoes-esquerda, body\.performance-mode \.part-acoes-esquerda \{ display: none !important; \}/);
  // Puxar curto abre as opções; puxar forte/fundo edita na hora.
  assert.match(html, /posicaoFinal >= 56\) \{\s+_partDefinirAcoesEsquerda\(g\.part, true\);/);
  assert.match(html, /_puxouForteEditar[\s\S]*?_partEntrarEdicao\(g\.part\);/);
  // Toque no botão de ação clica nele (não é engolido pelo fechar).
  assert.match(html, /!\(e\.target\.closest && e\.target\.closest\('\.part-acao-btn'\)\)/);
});

test('Editar fecha as opções e entra na seção; abrir/ fechar gerencia foco', () => {
  const classes = new Set();
  const btnEditar = { tabIndex: -1 }, btnDuplicar = { tabIndex: -1 };
  const caixa = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  const part = {
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle(c, v) { v ? classes.add(c) : classes.delete(c); }
    },
    querySelector: sel => sel === '.part-acoes-esquerda' ? caixa : null,
    querySelectorAll: sel => sel.includes('esquerda') ? [btnEditar, btnDuplicar] : []
  };
  let entrou = null;
  const ctx = {
    console, setTimeout, clearTimeout, isViewer: false, _emModoShow: () => false,
    document: { querySelectorAll: () => [part] },
    _partEntrarEdicao: p => { entrou = p; return true; }
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('function _partFecharAcoesEsquerda', '// Teclado sobe e cobre'), ctx);
  ctx._part = part;
  ctx._btn = { closest: () => part };

  vm.runInContext('_partDefinirAcoesEsquerda(_part, true)', ctx);
  assert.equal(classes.has('acoes-esquerda-abertas'), true);
  assert.equal(caixa.attrs['aria-hidden'], 'false');
  assert.deepEqual([btnEditar.tabIndex, btnDuplicar.tabIndex], [0, 0]);

  vm.runInContext('_partEditarAcao(_btn)', ctx);
  assert.equal(entrou, part, 'Editar entra naquela seção');
  assert.equal(classes.has('acoes-esquerda-abertas'), false);
  assert.deepEqual([btnEditar.tabIndex, btnDuplicar.tabIndex], [-1, -1]);

  ctx.isViewer = true; entrou = null;
  vm.runInContext('_partEditarAcao(_btn)', ctx);
  assert.equal(entrou, null, 'visitante não edita');
});
