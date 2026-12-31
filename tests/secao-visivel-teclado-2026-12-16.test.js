// Seção visível acima do teclado, sem sair da edição ao rolar — 2026-12-16.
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

test('teclado: rola o necessário para campo/cursor ficarem visíveis', () => {
  const rolou = [];
  const timers = [];
  const ouvintesVV = {};
  const vars = {};
  const campo = { rect: { top: 560, bottom: 650, height: 90 },
    getBoundingClientRect() { return this.rect; } };
  const part = { rect: { top: 520, bottom: 680, height: 160 },
    classList: { contains: c => c === 'editando-secao' },
    contains: el => el === campo,
    querySelector: () => campo,
    getBoundingClientRect() { return this.rect; } };
  const ctx = {
    console, isViewer: false, _emModoShow: () => false,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout() {},
    document: {
      activeElement: campo,
      documentElement: { style: { setProperty: (k, v) => { vars[k] = v; } } }
    },
    window: {
      innerHeight: 800,
      visualViewport: { height: 500, offsetTop: 0,
        addEventListener: (t, fn) => { ouvintesVV[t] = fn; } },
      addEventListener() {},
      scrollBy: o => rolou.push(o)
    }
  };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  vm.runInContext(trecho('// Teclado sobe e cobre a seção', '// Edição de seção é intencional'), ctx);
  ctx._part = part; ctx._campo = campo;

  assert.equal(vm.runInContext('_partTecladoAlturaAtual()', ctx), 300);
  vm.runInContext('_partRolarEdicaoVisivel(_part, _campo)', ctx);
  assert.equal(vars['--teclado-altura'], '300px');
  assert.deepEqual(rolou, [{ top: 168, left: 0, behavior: 'auto' }],
    'fundo do campo encosta acima do teclado, com respiro');

  // Já visível: não puxa a página de volta (rolagem manual é do Neto).
  campo.rect = { top: 200, bottom: 290, height: 90 };
  part.rect = { top: 160, bottom: 320, height: 160 };
  vm.runInContext('_partRolarEdicaoVisivel(_part, _campo)', ctx);
  assert.equal(rolou.length, 1);

  // Agendamento cobre a animação do teclado; resize do visualViewport também.
  vm.runInContext('_partAgendarRolagemEdicao(_part, _campo)', ctx);
  assert.deepEqual(timers.map(t => t.ms), [0, 120, 320]);
  campo.closest = () => part;
  ouvintesVV.resize();
  assert.ok(timers.length >= 6, 'resize com teclado reagenda a correção');

  assert.match(html, /\.song-part\.editando-secao \{[^}]*scroll-margin-bottom: calc\(170px \+ var\(--teclado-altura/s);
  assert.match(html, /_partAgendarRolagemEdicao\(part, ta\)/);
  assert.match(html, /_partAgendarRolagemEdicao\(part, e\.target\)/);
});

test('rolar para baixo não sai da edição; tocar fora sem mover encerra', () => {
  const ouvintes = {};
  let blurs = 0;
  const ativo = { blur() { blurs++; } };
  const ctx = {
    console,
    document: {
      activeElement: ativo,
      addEventListener: (t, fn) => { (ouvintes[t] = ouvintes[t] || []).push(fn); },
      removeEventListener: (t, fn) => {
        ouvintes[t] = (ouvintes[t] || []).filter(f => f !== fn);
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(trecho('// Tocar fora encerra a edição', '// Apertar fora de um campo'), ctx);
  ctx._ativo = ativo;
  const disparar = (tipo, ev) => (ouvintes[tipo] || []).slice().forEach(fn => fn(ev));

  // Começou fora e arrastou para rolar: foco/rascunho ficam.
  vm.runInContext("_partBlurSeToque({pointerId:1,clientX:100,clientY:500}, _ativo)", ctx);
  disparar('pointermove', { pointerId: 1, clientX: 100, clientY: 430 });
  disparar('pointerup', { pointerId: 1, clientX: 100, clientY: 430 });
  assert.equal(blurs, 0, 'rolagem não deu blur');

  // Toque parado fora: encerra ao soltar.
  vm.runInContext("_partBlurSeToque({pointerId:2,clientX:100,clientY:500}, _ativo)", ctx);
  disparar('pointerup', { pointerId: 2, clientX: 102, clientY: 503 });
  assert.equal(blurs, 1, 'toque fora encerra a edição');

  assert.match(html, /_partBlurSeToque\(e, ativo\)/);
});
