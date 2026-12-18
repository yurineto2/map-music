'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('rolagem nasce parada e o show começa desativado para todos', () => {
  assert.match(html, /id="scroll-speed" min="0" max="100" value="0"/);
  assert.match(html, /id="scroll-speed-val">0<\/span>/);
  // Anfitrião/solo: entrar no show não força velocidade nenhuma
  assert.match(html, /_rolagemParar\(\); \/\/ show começa com a rolagem desativada/);
  assert.doesNotMatch(html, /prevSpeed > 0 \? prevSpeed : 1/);
  // Visitante: entrar na sala Wi-Fi e no show começa parado
  assert.equal((html.match(/_rolagemParar\(\); \/\/ visitante entra na sala/g) || []).length, 1);
  assert.match(html, /_rolagemParar\(\); \/\/ entrar no show \(visitante\)/);
});

test('estado do anfitrião nunca ativa a rolagem do visitante', () => {
  assert.doesNotMatch(html, /estado\.scrollSpeed/);
  assert.doesNotMatch(html, /scrollSpeed: parseInt/);
  assert.doesNotMatch(html, /_viewerRolagemLocal = false/);
  assert.match(html, /o estado do anfitrião nunca ativa/);
});

test('rolagem automática só roda dentro do Modo Show, sem vazar', () => {
  assert.match(html, /if \(speed > 0 && !_emModoShow\(\)\) speed = 0;/);
  assert.match(html, /if \(!_emModoShow\(\)\) \{ _rolagemParar\(\); return; \}/);
  // Sair da sala/show para timers e zera controles
  assert.match(html, /function _redeSairViewer\(restaurar\) \{\s*_rolagemParar\(\);/);
  assert.match(html, /function _redeEncerrarHost\(\) \{\s*_rolagemParar\(\);/);
  assert.match(html, /function desconectar\(\) \{\s*if \(!isHost && !isViewer\) return;[\s\S]{0,120}_rolagemParar\(\);/);
  assert.match(html, /function stopScroll\(\) \{\s*_marcarRolagemLocal\(\);\s*_rolagemParar\(\);\s*\}/);
  // Background/bfcache só retoma dentro do show
  assert.equal((html.match(/_scrollSpeedBefore > 0 && _emModoShow\(\)/g) || []).length, 2);
});

test('trocar de música respeita a escolha atual, sem religar sozinho', () => {
  assert.match(html, /const spd = parseInt\(document\.getElementById\('scroll-speed'\)\.value\) \|\| 0;\s*if \(spd > 0\) _setScroll\(spd\);/);
  assert.doesNotMatch(html, /\|\| 9;\s*_setScroll\(spd\)/);
});

test('motor de rolagem: fora do show não roda; sair do show para na hora', () => {
  const vm = require('node:vm');
  const inicio = html.indexOf('let scrollInterval = null;');
  const fim = html.indexOf('let tapTimes = [];', inicio);
  assert.ok(inicio > 0 && fim > inicio);
  const codigo = html.slice(inicio, fim);

  const classes = new Set();
  const slider = { value: '0' };
  const val = { innerText: '0' };
  let rafCb = null;
  const ctx = {
    window: { scrollBy() {} },
    document: {
      getElementById(id) {
        if (id === 'app-body') return { classList: { contains: (c) => classes.has(c) } };
        if (id === 'scroll-speed') return slider;
        if (id === 'scroll-speed-val') return val;
        return null;
      },
      querySelector: () => null,
    },
    requestAnimationFrame(cb) { rafCb = cb; return 1; },
    cancelAnimationFrame() { rafCb = null; },
    clearInterval() {},
  };
  vm.createContext(ctx);
  vm.runInContext(codigo + '\nthis._setScroll = _setScroll; this._rolagemParar = _rolagemParar;', ctx);

  // Fora do show: pedir velocidade não liga nada
  slider.value = '10';
  ctx._setScroll(10);
  assert.equal(rafCb, null);

  // Dentro do show: só liga quando a pessoa ativa
  classes.add('performance-mode');
  ctx._setScroll(10);
  assert.equal(typeof rafCb, 'function');

  // Saiu do show com a rolagem ligada: o próximo frame para e zera
  classes.delete('performance-mode');
  const passo = rafCb;
  passo(1000);
  assert.equal(slider.value, 0);
  assert.equal(val.innerText, '0');
});
