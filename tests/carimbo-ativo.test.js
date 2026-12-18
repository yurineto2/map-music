'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const { decidirCarimbo, validarArgs } = require('../scripts/carimbar-contas-ativas');

test('decisão do carimbo espelha o status e preserva admin', () => {
  assert.deepEqual(decidirCarimbo('ativo', {}),
    { ativo: true, claims: { ativo: true }, mudou: true });
  assert.deepEqual(decidirCarimbo('pendente', { ativo: true }),
    { ativo: false, claims: { ativo: false }, mudou: true });
  assert.deepEqual(decidirCarimbo('bloqueado', {}),
    { ativo: false, claims: { ativo: false }, mudou: true });
  // Admin é sempre ativo e nunca perde a claim admin.
  assert.deepEqual(decidirCarimbo('pendente', { admin: true }),
    { ativo: true, claims: { admin: true, ativo: true }, mudou: true });
  assert.equal(decidirCarimbo('ativo', { ativo: true }).mudou, false);
});

test('script exige alvo único e confirmação exata para aplicar', () => {
  assert.throws(() => validarArgs({}), /exatamente um alvo/);
  assert.throws(() => validarArgs({ todas: true, uid: 'x' }), /exatamente um alvo/);
  assert.throws(() => validarArgs({ todas: true, apply: true }), /--confirmar TODAS/);
  assert.throws(() => validarArgs({ email: 'a@b.c', apply: true, confirmar: 'outro@b.c' }),
    /--confirmar a@b\.c/);
  assert.equal(validarArgs({ todas: true, apply: true, confirmar: 'TODAS' }), 'TODAS');
  assert.equal(validarArgs({ uid: 'abc' }), 'abc');
});

test('cliente reconhece o carimbo ativo/admin no token', () => {
  assert.match(html, /async function _sessionCarimbo\(\)/);
  assert.match(html, /ativo: claims\.ativo === true \|\| claims\.admin === true/);
  assert.match(html, /emailVerificado: claims\.email_verified === true/);
  assert.match(html, /sessaoCarimbo: _sessionCarimbo/);
  assert.match(html, /function _entrarComCarimbo\(uid, email, admin\)/);
});

test('login, boot e PIN entram pelo carimbo sem ler o perfil', () => {
  const usos = html.match(/_entrarComCarimbo\(/g) || [];
  // definição + login + boot + PIN
  assert.ok(usos.length >= 4, 'usos de _entrarComCarimbo: ' + usos.length);
  assert.match(html, /const carimboLogin = await _carimboSessao\(\)/);
  assert.match(html, /var carimboBoot = await _carimboSessao\(\)/);
  assert.match(html, /var carimboPin = await _carimboSessao\(\)/);
});

test('provisório só com cota esgotada e e-mail confirmado, sem gravar graça', () => {
  assert.match(html, /function _entrarProvisorioCota\(uid, email, erro\)/);
  assert.match(html, /if \(!_ehCotaEsgotada\(erro\)\) return false;/);
  assert.match(html, /_ehCotaEsgotada\(erroConsultaPerfil\) &&\s*\n\s*carimboLogin\.emailVerificado/);
  // Provisório não registra acesso confirmado nem status ativo local.
  const trecho = html.slice(html.indexOf('function _entrarProvisorioCota'),
    html.indexOf('function _emAcessoProvisorio'));
  assert.doesNotMatch(trecho, /_registrarAcessoConfirmado/);
  assert.match(trecho, /'provisorio'/);
});

test('servidor respondendo manda mais que carimbo antigo na checagem periódica', () => {
  assert.match(html, /var st = pf \? \(adminWatch \? 'ativo' : _statusAcessoEfetivo\(pf\)\) : 'ativo';/);
  assert.match(html, /_emAcessoProvisorio\(uidWatch\)/);
});
