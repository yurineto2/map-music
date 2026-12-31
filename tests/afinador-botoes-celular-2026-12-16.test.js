const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function blocoCelular() {
  const inicio = html.indexOf('@media (max-width:767px) {\n  #tuner-btn');
  assert.notEqual(inicio, -1, 'bloco do afinador no celular existe');
  const fim = html.indexOf('@media (max-width:767px) and (orientation:landscape)', inicio);
  assert.notEqual(fim, -1);
  return html.slice(inicio, fim);
}

test('celular: botões do afinador menores e ainda tocáveis', () => {
  const css = blocoCelular();
  assert.match(css, /#tuner-btn \{ width:42px; height:92px;/);
  assert.match(css, /\.tuner-close \{ width:40px; height:40px;/);
  assert.match(css, /\.tuner-chip \{ min-height:40px; padding:7px 12px;/);
  assert.match(css, /\.tuner-strings \{ grid-template-columns:repeat\(auto-fit,minmax\(42px,1fr\)\); gap:6px; \}/);
  assert.match(css, /\.tuner-string \{ min-width:42px; min-height:52px;/);
  assert.match(css, /\.tuner-fonte-btn \{ min-height:44px; padding:9px 12px;/);
  // 6 cordas cabem numa linha no painel do celular (6*42 + 5*6 = 282px)
  assert.ok(6 * 42 + 5 * 6 <= 340 - 28);
});

test('celular paisagem: botões compactos sem sumir', () => {
  assert.match(html, /@media \(max-width:767px\) and \(orientation:landscape\) \{[\s\S]*?\.tuner-chip \{ min-height:38px;/);
  assert.match(html, /@media \(max-width:767px\) and \(orientation:landscape\) \{[\s\S]*?\.tuner-string \{ min-height:48px; \}/);
});

test('tablet e PC mantêm tamanhos base do afinador', () => {
  assert.match(html, /\.tuner-chip \{[^}]*min-height: 48px;/s);
  assert.match(html, /\.tuner-string \{[^}]*min-height:64px/s);
  assert.match(html, /\.tuner-fonte-btn \{ min-height:52px;/);
  assert.match(html, /@media \(min-width: 768px\) \{ #tuner-panel \{ width: min\(390px/);
});

test('afinador direto, fonte e fechar preservados', () => {
  assert.match(html, /class="tuner-close" onclick="toggleTuner\(false\)" aria-label="Fechar afinador"/);
  assert.doesNotMatch(html, /Iniciar afinação/);
  assert.match(html, /id="tuner-fonte-acoes"/);
});
