'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// Carrega o motor real de rolagem (helpers + _setScroll) num contexto falso
// com contêiner de show, relógio de quadros controlado e slider.
function carregarMotor(truncaScrollTop) {
  const inicio = html.indexOf('let scrollInterval = null;');
  const fim = html.indexOf('let tapTimes = [];', inicio);
  assert.ok(inicio > 0 && fim > inicio, 'motor de rolagem encontrado');
  let scrollTopReal = 0;
  const layout = { scrollHeight: 10000, clientHeight: 800 };
  Object.defineProperty(layout, 'scrollTop', {
    get: () => scrollTopReal,
    // iOS renderiza/lê a rolagem em pixels inteiros; Android aceita fração.
    set: (v) => { scrollTopReal = truncaScrollTop ? Math.trunc(v) : v; },
  });
  const conteudo = { style: { transform: '' } };
  const slider = { value: '0' };
  const val = { innerText: '0' };
  let rafCb = null;
  const ctx = {
    window: { scrollY: 0, scrollBy() {}, scrollTo(x, y) { this.scrollY = y; } },
    document: {
      getElementById(id) {
        if (id === 'app-body') return { classList: { contains: (c) => c === 'performance-mode' } };
        if (id === 'scroll-speed') return slider;
        if (id === 'scroll-speed-val') return val;
        return null;
      },
      querySelector: (sel) => (sel === '.main-layout' ? layout : sel === '.notes-section' ? conteudo : null),
    },
    requestAnimationFrame(cb) { rafCb = cb; return 1; },
    cancelAnimationFrame() { rafCb = null; },
    clearInterval() {},
  };
  vm.createContext(ctx);
  vm.runInContext(html.slice(inicio, fim) + '\nthis._setScroll = _setScroll; this._rolagemParar = _rolagemParar;', ctx);
  // Avança quadros a 60fps a partir de t0; devolve a posição após cada quadro.
  function quadros(n, t0) {
    const posicoes = [];
    let t = t0;
    for (let i = 0; i < n; i++) {
      const cb = rafCb;
      assert.equal(typeof cb, 'function', 'motor continua agendando quadros');
      cb(t);
      const m = /translate3d\(0,-([0-9.]+)px,0\)/.exec(conteudo.style.transform || '');
      posicoes.push(layout.scrollTop + (m ? Number(m[1]) : 0));
      t += 1000 / 60;
    }
    return { posicoes, proximoT: t };
  }
  return { ctx, layout, conteudo, slider, val, quadros, temRaf: () => rafCb !== null };
}

test('velocidade baixa anda subpixel a cada quadro, sem pulinho de 1px', () => {
  const { ctx, quadros } = carregarMotor();
  ctx._setScroll(50); // ~11px/s: antes ficava ~6 quadros parado e pulava 1px
  const { posicoes } = quadros(61, 1000);
  for (let i = 1; i < posicoes.length; i++) {
    const passo = posicoes[i] - posicoes[i - 1];
    assert.ok(passo > 0, `quadro ${i} avançou (passo ${passo})`);
    assert.ok(passo < 1, `quadro ${i} sem salto quantizado (passo ${passo})`);
  }
  // 1 segundo a ~11px/s
  assert.ok(Math.abs(posicoes[60] - Math.exp(0.0483 * 49)) < 0.5, `total ${posicoes[60]}`);
});

test('velocidades relatadas andam constantes no iOS e no Android', () => {
  for (const trunca of [true, false]) {
    for (const velocidade of [2, 6, 13, 25, 37, 48]) {
      const { ctx, quadros } = carregarMotor(trunca);
      ctx._setScroll(velocidade);
      const { posicoes } = quadros(181, 0); // 3 segundos a 60fps
      const esperadoPorQuadro = Math.exp(0.0483 * (velocidade - 1)) / 60;
      for (let i = 1; i < posicoes.length; i++) {
        const passo = posicoes[i] - posicoes[i - 1];
        assert.ok(passo > 0, `${trunca ? 'iOS' : 'Android'} v${velocidade} quadro ${i} parado`);
        assert.ok(Math.abs(passo - esperadoPorQuadro) < 0.001,
          `${trunca ? 'iOS' : 'Android'} v${velocidade} quadro ${i}: ${passo} != ${esperadoPorQuadro}`);
      }
    }
  }
});

test('velocidade alta também é contínua e proporcional ao tempo', () => {
  const { ctx, quadros } = carregarMotor();
  ctx._setScroll(100); // ~120px/s
  const { posicoes } = quadros(61, 0);
  for (let i = 1; i < posicoes.length; i++) {
    const passo = posicoes[i] - posicoes[i - 1];
    assert.ok(passo > 1.5 && passo < 2.5, `passo regular ${passo}`);
  }
  assert.ok(Math.abs(posicoes[60] - Math.exp(0.0483 * 99)) < 2, `total ${posicoes[60]}`);
});

test('engasgo/background não vira salto: dt limitado e retoma do ponto', () => {
  const { ctx, layout, quadros } = carregarMotor();
  ctx._setScroll(100);
  const inicial = quadros(10, 0);
  const proximoT = inicial.proximoT;
  const antes = inicial.posicoes[inicial.posicoes.length - 1];
  // próximo quadro só 5 segundos depois (background/engasgo)
  const { posicoes } = quadros(1, proximoT + 5000);
  const salto = posicoes[0] - antes;
  assert.ok(salto > 0 && salto <= Math.exp(0.0483 * 99) * 0.05 + 0.001, `sem salto (${salto}px)`);
});

test('arrastar com o dedo durante a automática não volta: adota a posição real', () => {
  const { ctx, layout, quadros } = carregarMotor();
  ctx._setScroll(50);
  let r = quadros(30, 0);
  layout.scrollTop += 400; // dedo adiantou a cifra
  r = quadros(2, r.proximoT);
  assert.ok(r.posicoes[1] > 400, `segue de onde o dedo deixou (${r.posicoes[1]})`);
  layout.scrollTop = 0; // trocou de música: topo
  r = quadros(2, r.proximoT);
  assert.ok(r.posicoes[1] < 1, `recomeça do topo (${r.posicoes[1]})`);
});

test('Parar para na hora e zera; religar não salta', () => {
  const { ctx, layout, conteudo, slider, quadros, temRaf } = carregarMotor(true);
  slider.value = '50';
  ctx._setScroll(50);
  const { posicoes } = quadros(30, 0);
  const ondeParou = posicoes[posicoes.length - 1];
  ctx._rolagemParar();
  assert.equal(temRaf(), false);
  assert.equal(slider.value, 0);
  assert.equal(conteudo.style.transform, '');
  assert.ok(Math.abs(layout.scrollTop - ondeParou) <= 0.5, 'parar confirma a posição visual');
  ctx._setScroll(50);
  const religado = quadros(2, 10000).posicoes;
  assert.ok(Math.abs(religado[1] - ondeParou) < 1, 'religa do mesmo ponto');
});

test('chrome fixo do show sem backdrop-filter e pulso sem box-shadow animado', () => {
  // blur sobre a cifra rolando força repintura a cada quadro no tablet
  for (const sel of ['body.performance-mode #sala-fab{', '.teleprompter-panel {', '.perf-song-indicator {', '#perf-font-ctrl {', '#perf-repertorio-btn {']) {
    const i = html.indexOf(sel);
    assert.ok(i > 0, sel);
    assert.doesNotMatch(html.slice(i, html.indexOf('}', i)), /backdrop-filter\s*:/, sel);
  }
  assert.doesNotMatch(html, /id="frases-toggle-btn"[\s\S]{0,600}?backdrop-filter\s*:/);
  const pulso = html.slice(html.indexOf('@keyframes pulseBorder'), html.indexOf('body.performance-mode .mode-show-container {'));
  assert.doesNotMatch(pulso, /box-shadow\s*:/);
  assert.match(html, /animation: pulseBorder 1\.6s ease-in-out infinite/);
});
