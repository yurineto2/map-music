// Deslize da seção sem sobreposição/fantasma — 2026-12-17.
// Vídeo do Neto no tablet: título/notas sobrepostos nos botões ao puxar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function fakePart() {
  const classes = new Set();
  const conteudo = { style: {} };
  const acoes = { style: {} };
  const acoesEsq = { style: {} };
  return {
    classes, conteudo, acoes, acoesEsq,
    classList: {
      toggle(c, on) { if (on) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); },
    },
    querySelector(sel) {
      if (sel === '.part-conteudo') return conteudo;
      if (sel === '.part-acoes') return acoes;
      if (sel === '.part-acoes-esquerda') return acoesEsq;
      return null;
    },
  };
}

test('swipe revela só o painel do lado puxado, sem fantasma', () => {
  const ctx = { console, _partSwipeExcluirLimite: () => 260 };
  vm.createContext(ctx);
  const i = html.indexOf('function _partSwipeTx(g, dx)');
  const j = html.indexOf('document.addEventListener(\'pointermove\'', i);
  assert.ok(i >= 0 && j > i);
  vm.runInContext(html.slice(i, j), ctx);

  const part = fakePart();
  const g = { part, aberta: false, abertaEsquerda: false };
  ctx._g = g;
  // Direita: só Editar/Duplicar (painel esquerdo) pode aparecer.
  assert.equal(vm.runInContext('_partSwipeAplicar(_g, 180)', ctx), 168);
  assert.ok(part.classes.has('swipe-dir-direita'));
  assert.ok(!part.classes.has('swipe-dir-esquerda'));
  assert.equal(part.conteudo.style.transform, 'translate3d(168px,0,0)');
  // Esquerda: só Limpar/Excluir (painel direito) pode aparecer.
  assert.equal(vm.runInContext('_partSwipeAplicar(_g, -180)', ctx), -168);
  assert.ok(part.classes.has('swipe-dir-esquerda'));
  assert.ok(!part.classes.has('swipe-dir-direita'));
  assert.equal(part.conteudo.style.transform, 'translate3d(-168px,0,0)');
  // Forte continua marcando total dos dois lados.
  vm.runInContext('_partSwipeAplicar(_g, 400)', ctx);
  assert.ok(part.classes.has('swipe-editar-total'));
  vm.runInContext('_partSwipeAplicar(_g, -400)', ctx);
  assert.ok(part.classes.has('swipe-excluir-total'));
  // Limpeza do gesto remove as classes de direção.
  assert.match(html, /classList\.remove\('gesto-ativo'[^)]*'swipe-dir-direita', 'swipe-dir-esquerda'\)/);
});

test('botões opacos sem blur e conteúdo como cartão opaco isolado', () => {
  for (const cls of ['editar', 'duplicar', 'limpar', 'excluir']) {
    const m = html.match(new RegExp('\\.part-acao-' + cls + ' \\{ background: ([^;]+); \\}'));
    assert.ok(m, cls);
    assert.match(m[1], /^#[0-9a-f]{6}$/i, cls + ' opaco: ' + m[1]);
  }
  assert.doesNotMatch(html, /\.part-acao-(limpar|excluir) \{[^}]*backdrop-filter/);
  // Durante o gesto, visibilidade é só do lado revelado.
  assert.match(html, /\.song-part\.gesto-ativo\.swipe-dir-direita \.part-acoes-esquerda \{ visibility: visible; \}/);
  assert.match(html, /\.song-part\.gesto-ativo\.swipe-dir-esquerda \.part-acoes \{ visibility: visible; \}/);
  assert.doesNotMatch(html, /\.song-part\.gesto-ativo \.part-acoes(-esquerda)? \{ visibility: visible; \}/);
  // Conteúdo opaco acima dos painéis, cartão isolado.
  assert.match(html, /\.part-conteudo \{\s*\n\s*position: relative; z-index: 2; background: var\(--bg-secondary\);/);
  assert.match(html, /\.song-part \{[^}]*isolation: isolate;/s);
});
