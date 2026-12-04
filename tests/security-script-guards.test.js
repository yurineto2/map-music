'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
const env = { ...process.env };
delete env.GOOGLE_APPLICATION_CREDENTIALS;

test('migração exige confirmação explícita do projeto antes de gravar', () => {
  const result = spawnSync(process.execPath, [
    path.join(root, 'scripts/migrate-firestore-security.js'), '--apply'
  ], { encoding: 'utf8', env });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--confirm-project=map-music-eb8aa/);
});

test('migração exige confirmação de backup antes de gravar', () => {
  const result = spawnSync(process.execPath, [
    path.join(root, 'scripts/migrate-firestore-security.js'),
    '--apply', '--confirm-project=map-music-eb8aa'
  ], { encoding: 'utf8', env });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--backup-verified/);
});

test('atribuição da custom claim exige confirmação explícita do projeto', () => {
  const result = spawnSync(process.execPath, [
    path.join(root, 'scripts/set-admin-claim.js'), 'uid-de-teste'
  ], { encoding: 'utf8', env });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--confirm-project=map-music-eb8aa/);
});

test('códigos de sala novos usam gerador criptográfico e oito campos de entrada', () => {
  const html = require('node:fs').readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.includes('function gerarCodigoSala() {'));
  assert.ok(html.includes("return _tokenSeguro(8, '0123456789');"));
  assert.equal((html.match(/id="d[0-7]"/g) || []).length, 8);
  assert.equal(html.includes('function gerarCodigo4'), false);
});

test('regras não contêm permissões globais abertas nem blocos duplicados', () => {
  const rules = require('node:fs').readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  assert.equal((rules.match(/rules_version = '2';/g) || []).length, 1);
  assert.doesNotMatch(rules, /allow\\s+read,\\s*write\\s*:\\s*if\\s+true\\s*;/);
  assert.ok(rules.includes('function activeUser()'));
  assert.ok(rules.includes('function isAdmin()'));
});
