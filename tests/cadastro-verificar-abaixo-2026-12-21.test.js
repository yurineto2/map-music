// 2026-12-21: Verificar disponibilidade abaixo de nome + email,
// só ativa com os dois preenchidos (foto do cadastro).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('ordem no step 1: nome, email, verificar, depois etapa 2', () => {
  const iNome = html.indexOf('id="ob-nome"');
  const iEmail = html.indexOf('id="ob-email"');
  const iBtn = html.indexOf('id="ob-btn-verificar"');
  const iStep2 = html.indexOf('id="ob-step-2"');
  assert.ok(iNome > 0 && iEmail > iNome && iBtn > iEmail && iStep2 > iBtn,
    [iNome, iEmail, iBtn, iStep2].join(','));
  assert.strictEqual(html.split('id="ob-btn-verificar"').length - 1, 1);
});

function montar(nome, email) {
  const els = {
    'ob-nome': { value: nome },
    'ob-email': { value: email },
    'ob-btn-verificar': { disabled: true, style: {}, attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; } },
    'ob-email-msg': { textContent: '', style: {} },
  };
  const document = { getElementById: id => els[id] || null };
  const _i18n = k => k;
  const m = html.match(/function _obAtualizarBtnVerificar\(\) \{[\s\S]*?\n\}/);
  assert.ok(m, 'função não encontrada');
  const fn = new Function('document', '_i18n', m[0] + '; return _obAtualizarBtnVerificar;')(document, _i18n);
  return { els, pronto: fn() };
}

test('só nome: desabilitado; só email: desabilitado', () => {
  assert.strictEqual(montar('jurandir', '').pronto, false);
  assert.strictEqual(montar('', 'a@b.com').pronto, false);
  assert.strictEqual(montar('j', 'a@b.com').pronto, false);
  assert.strictEqual(montar('jurandir', 'a@b').pronto, false);
});

test('nome + email válido: ativa, opaco, sem msg de erro', () => {
  const { els, pronto } = montar('jurandir', 'a@b.com');
  assert.strictEqual(pronto, true);
  assert.strictEqual(els['ob-btn-verificar'].disabled, false);
  assert.strictEqual(els['ob-btn-verificar'].style.opacity, '1');
  assert.strictEqual(els['ob-email-msg'].textContent, '');
});

test('email inválido digitado: feedback claro e botão apagado', () => {
  const { els, pronto } = montar('jurandir', 'abc');
  assert.strictEqual(pronto, false);
  assert.strictEqual(els['ob-btn-verificar'].disabled, true);
  assert.strictEqual(els['ob-btn-verificar'].style.opacity, '0.4');
  assert.strictEqual(els['ob-email-msg'].textContent, 'invalidEmail');
});

test('fluxo preservado: verificar reserva e avança pra etapa 2', () => {
  assert.match(html, /async function obVerificarNomeEAvancar\(\)/);
  assert.match(html, /if \(_obNomeDisponivel\) _obAvancarStep2\(\);/);
  assert.match(html, /verificarNomeDisponivel\(val\)/);
});
