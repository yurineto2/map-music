const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const boot = html.slice(html.indexOf("document.addEventListener('DOMContentLoaded'"),
                        html.indexOf('// ── Auto-foco'));

test('boas-vindas pelo nome aparecem já no splash', () => {
  assert.match(html, /'Bem-vindo, ' \+ nome/);
  assert.match(html, /el\.textContent = nome \? \('Bem-vindo, ' \+ nome\) : 'Bem-vindo'/);
  // script imediato logo depois do splash, antes do resto do app
  assert.ok(html.indexOf('Boas-vindas imediatas') < html.indexOf('id="onboarding-overlay"'));
});

test('sem passos falsos e boas-vindas por cerca de 3 segundos', () => {
  assert.doesNotMatch(boot, /Splash informativo/);
  assert.doesNotMatch(boot, /perfil\.nome \? 1800 : 4000/);
  assert.match(boot, /var minimo = 3000;/);
  assert.match(boot, /restante = Math\.max\(0, minimo - \(agora - _bootInicio\)\)/);
});

test('marcos reais e barra por transform', () => {
  assert.match(boot, /_splashStep\('Restaurando sessão\.\.\.', 22\)/);
  assert.match(boot, /_splashStep\('Confirmando acesso\.\.\.', 78\)/);
  assert.match(html, /id="ob-splash-bar"[^>]*transform:scaleX/);
  assert.doesNotMatch(boot, /bar\.style\.width/);
});

test('splash só sai com destino pronto, em todos os caminhos', () => {
  assert.match(boot, /function _concluirAbertura\(registrado\)/);
  assert.ok((boot.match(/_concluirAbertura\(true\)/g) || []).length >= 3);
  assert.match(boot, /_concluirAbertura\(false\)/);
  assert.match(boot, /posEntrada\(\)/);
});

test('listeners não essenciais depois da primeira pintura', () => {
  assert.match(boot, /setTimeout\(function\(\) \{\s*window\.dispatchEvent\(new Event\('firebase-ready'\)\);\s*\}, 400\)/);
  assert.match(boot, /requestIdleCallback\(aplicar/);
});
