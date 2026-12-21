// 2026-12-21: hero Map Music Pro bem maior, formulário embaixo sem vazio
// no rodapé e versão discreta centralizada embaixo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('hero grande e legível, formulário descido e equilibrado', () => {
  // Hero ocupa o espaço livre (sem tela vazia embaixo) e centra o nome.
  assert.match(html, /#onboarding-overlay \.ob-hero \{\n  flex: 1 1 auto; min-height: 0; justify-content: center;/);
  // Nome bem maior no celular e maior ainda em tablet/PC.
  assert.match(html, /font-size: clamp\(54px, 14\.5vw, 68px\)/);
  assert.match(html, /font-size: clamp\(72px, 8vw, 88px\)/);
  // Formulário não estica: fica embaixo, logo acima da versão.
  assert.match(html, /#onboarding-overlay \.ob-form \{\n  flex: 0 0 auto;/);
  // Etapa 2 (a mais alta) encolhe o hero pra continuar numa tela só.
  assert.match(html, /#onboarding-overlay:has\(#ob-step-2\[style\*="flex"\]\) \.ob-hero h1 \{\n  font-size: 36px;/);
  // Teclado aberto / tela baixa continua encolhendo o hero.
  assert.match(html, /@media \(max-height: 520px\)/);
  assert.match(html, /@media \(max-height: 720px\)/);
});

test('versão atual discreta, centralizada no rodapé, da mesma constante', () => {
  assert.ok(html.includes('id="ob-versao"'));
  assert.match(html, /#onboarding-overlay \.ob-versao \{\n  flex: 0 0 auto; text-align: center;/);
  const versao = html.match(/const APP_VERSION = '([^']+)'/)[1];
  assert.ok(html.includes('>Versão ' + versao + '<'));
  assert.ok(html.includes("el.textContent='Versão '+APP_VERSION"));
  // Rodapé fica depois do formulário, dentro do overlay de entrada.
  const iForm = html.indexOf('</div><!-- /ob-form -->');
  const iVersao = html.indexOf('id="ob-versao"');
  const iFim = html.indexOf('</div><!-- /onboarding-overlay -->');
  assert.ok(iForm > 0 && iVersao > iForm && iFim > iVersao);
});
