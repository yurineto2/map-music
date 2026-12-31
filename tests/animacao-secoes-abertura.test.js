'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('fonte e título salvos nascem antes da primeira pintura, sem encolher', () => {
  const body = html.indexOf('<body id="app-body"');
  const splash = html.indexOf('id="ob-splash"');
  const trecho = html.slice(body, splash);
  assert.match(trecho, /map_fonte_partes_v1/);
  assert.match(trecho, /map_fonte_show_v1/);
  assert.match(trecho, /map_fonte_titulo_v1/);
  assert.match(trecho, /_cssFontes\.id = 'font-parts-css'/);
  assert.match(trecho, /_cssTitulo\.id = 'titulo-font-css'/);
  assert.match(trecho, /calc\(' \+ _fontePartesSalva \+ 'px \* var\(--fonte-escala, 1\)\) !important/);
  // nada de reaplicar fonte depois do splash em tempo ocioso
  const apos = html.slice(html.indexOf('function _aposSplash()'), html.indexOf('function _sairSplash()'));
  assert.doesNotMatch(apos, /_aplicarFontePartes|_aplicarTituloFonte/);
});

test('seções entram de baixo para cima em cascata na tela principal', () => {
  assert.match(html, /@keyframes secaoEntrando \{\s*from \{ opacity: 0; transform: translateY\(22px\); \}/);
  assert.match(html, /\.song-part\.secao-entrando \{[^}]*animation: secaoEntrando 0\.72s[^}]*animation-delay: var\(--secao-entrada-delay, 0ms\)/);
  const helper = html.slice(html.indexOf('function _animarEntradaSecoes'), html.indexOf('function _partesDaTela'));
  assert.match(helper, /Math\.min\(indice \* 120, 720\)/);
  assert.match(helper, /performance-mode/);
  assert.match(helper, /viewer-mode/);
  assert.match(helper, /prefers-reduced-motion: reduce/);
  assert.match(helper, /_secoesEntradaAberturaFeita/);
  assert.match(helper, /animationend/);
});

test('animação dispara na abertura e ao abrir música, não no estado da sala', () => {
  assert.match(html, /_animarEntradaSecoes\('abertura'\)/);
  assert.match(html, /_animarEntradaSecoes\('musica'\)/);
  const aplicar = html.slice(html.indexOf('function aplicarEstado'), html.indexOf('// ─── MODAL SALA'));
  assert.doesNotMatch(aplicar, /_animarEntradaSecoes/);
  const navegar = html.slice(html.indexOf('function navegarSetlist'), html.indexOf('function flashSwipe'));
  assert.doesNotMatch(navegar, /_animarEntradaSecoes/);
});
