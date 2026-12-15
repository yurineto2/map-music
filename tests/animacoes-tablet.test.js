'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function bloco(seletor) {
  const i = html.indexOf(seletor);
  assert.ok(i >= 0, seletor + ' presente');
  const ini = html.indexOf('{', i);
  const fim = html.indexOf('}', ini);
  return html.slice(ini, fim).replace(/\/\*[\s\S]*?\*\//g, '');
}

test('faixa LED anima por transform, nao background-position', () => {
  // background-position dentro do cabecalho sticky congela no
  // Safari/iPadOS (mesma causa do feixe do logo, PR #35).
  const led = bloco('\n.app-header::after {');
  assert.match(led, /animation: ledRun 10s linear infinite/);
  assert.match(led, /width: 200%/);
  assert.match(html, /@keyframes ledRun \{\s*0%\s*\{ transform: translateX\(0\); \}\s*100% \{ transform: translateX\(-50%\); \}/);
});

test('botoes com brilho pulsante nao usam backdrop-filter', () => {
  // blur + box-shadow animado no mesmo elemento congela no tablet.
  for (const sel of ['.btn-pad-flutuante {', '.btn-save-vitro {']) {
    assert.doesNotMatch(bloco(sel), /backdrop-filter/, sel);
  }
  assert.doesNotMatch(html, /backdrop-filter: blur\(24px\) saturate\(1\.6\)/);
  assert.match(html, /animation: pulseGreen 1\.8s ease-in-out infinite/);
  assert.match(html, /animation: pulseBorder 1\.6s ease-in-out infinite/);
});

test('sem will-change/contain permanentes em listas e secoes', () => {
  assert.doesNotMatch(html, /will-change: scroll-position/);
  assert.doesNotMatch(html, /contain: strict/);
  assert.doesNotMatch(bloco('.song-part {'), /will-change/);
});

test('brilho do album e barra de carga animam por transform', () => {
  assert.match(html, /@keyframes _acShine \{\s*0%\s*\{ transform: translateX\(0\) skewX\(-15deg\); \}/);
  assert.doesNotMatch(html, /@keyframes _acShine \{[^}]*left:/);
  assert.match(html, /@keyframes loadBar \{\s*0%\s*\{ transform: translateX\(-100%\)/);
  assert.doesNotMatch(html, /@keyframes loadBar \{[^}]*margin-left/);
});

test('movimento reduzido para decorativas e mantem funcionais', () => {
  assert.match(html, /animation-iteration-count:1!important/);
  assert.doesNotMatch(html, /@media\(prefers-reduced-motion:reduce\)\{\*,\*::before,\*::after\{animation-duration:0\.01ms!important;transition-duration:0\.01ms!important;\}\}/);
  // Tempo visual do metronomo, LED do afinador, sync e carregamento seguem.
  assert.match(html, /#metro-fab-btn\.metro-ativo #metro-pendulum\{animation:metroPendulum 0\.5s ease-in-out infinite!important;\}/);
  assert.match(html, /\.tuner-btn-led\{animation:tunerGlow 2s ease-in-out infinite!important;\}/);
  assert.match(html, /\.mm-loadbar\{animation:loadBar 1\.8s ease-in-out infinite!important;\}/);
  assert.match(html, /\.mm-spinner\{animation:spinAdm 0\.7s linear infinite!important;\}/);
});

test('todas as animacoes referenciadas tem @keyframes definido', () => {
  const definidas = new Set([...html.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]));
  const usadas = new Set([...html.matchAll(/animation:\s*([\w-]+)/g)].map(m => m[1]));
  usadas.delete('none');
  for (const nome of usadas) assert.ok(definidas.has(nome), nome + ' sem @keyframes');
});

test('service worker novo nao prende o tablet na versao antiga', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.match(sw, /map-music-shell-v6/);
  assert.match(sw, /cache: 'no-store'/);
  assert.match(html, /updateViaCache: 'none'/);
  assert.match(html, /controllerchange/);
  assert.match(html, /animation-play-state: running/);
});
