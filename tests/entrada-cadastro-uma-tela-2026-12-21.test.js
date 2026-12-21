// 2026-12-21: verificação completa entrada + cadastro — sem botão de
// testar servidor, sem duplicatas mortas, tudo em uma tela.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('desnecessário removido: servidor, link duplicado, idioma morto, features', () => {
  for (const morto of ['obDiagnosticarConexao', 'Testar conexão com servidor',
    'testConnection', 'ob-link-criar', 'createPrompt', 'ob-lang-select',
    'ob-lang-btn', 'chooseLanguage', 'ob-features', 'ob-feature-item',
    'A senha é gerida pelo Firebase']) {
    assert.ok(!html.includes(morto), morto);
  }
});

test('fluxo preservado: login, esqueci, idioma, cadastro em 2 etapas', () => {
  for (const vivo of ['id="login-email"', 'id="login-senha"', 'id="btn-login"',
    'id="ob-link-esqueci"', 'id="ob-lang-bar"', "obSelecionarIdioma('pt')",
    'id="ob-nome"', 'id="ob-email"', 'id="ob-btn-verificar"', 'id="ob-senha"',
    'id="ob-senha2"', 'id="ob-pin-0"', 'id="ob-chips"', 'id="ob-cta"',
    'async function obFazerLogin', 'async function terminarOnboarding']) {
    assert.ok(html.includes(vivo), vivo);
  }
  const i1 = html.indexOf('id="ob-etapa-1-label"');
  const iNome = html.indexOf('id="ob-nome"');
  const i2 = html.indexOf('id="ob-etapa-2-label"');
  const iSenha = html.indexOf('id="ob-senha"');
  assert.ok(i1 > 0 && iNome > i1 && i2 > iNome && iSenha > i2);
  assert.match(html, /step1:'Etapa 1 de 2/);
  assert.match(html, /step2:'Etapa 2 de 2/);
});

test('uma tela: hero grande ocupando o vazio, dvh, teclado encolhe, grade tablet/PC', () => {
  assert.match(html, /#onboarding-overlay \{ height: 100dvh; \}/);
  assert.match(html, /#onboarding-overlay \.ob-hero \{\n  flex: 1 1 auto; min-height: 0; justify-content: center;/);
  assert.match(html, /@media \(max-height: 520px\)/);
  assert.match(html, /@media \(max-height: 720px\)/);
  assert.match(html, /#ob-step-2\[style\*="flex"\] \{\n    display: grid !important;/);
  assert.match(html, /grid-template-columns: repeat\(4, 1fr\)/);
  assert.match(html, /\.ob-msg:empty/);
});
