'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const productionConfig = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8'));
const emulatorConfig = JSON.parse(fs.readFileSync(path.join(root, 'firebase.emulator.json'), 'utf8'));

test('configuração padrão não pode publicar o rascunho de regras', () => {
  const configuredRules = productionConfig.firestore.rules;
  assert.notEqual(configuredRules, 'firestore.rules.draft');
  assert.equal(
    fs.existsSync(path.join(root, configuredRules)),
    false,
    'o arquivo de regras de produção deve permanecer ausente até revisão explícita'
  );
});

test('emulador usa explicitamente o rascunho de regras', () => {
  assert.equal(emulatorConfig.firestore.rules, 'firestore.rules.draft');
  assert.equal(fs.existsSync(path.join(root, emulatorConfig.firestore.rules)), true);
});

test('comando npm de testes seleciona a configuração isolada do emulador', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.match(pkg.scripts['emulators:exec'], /--config firebase\.emulator\.json/);
});

test('workflows selecionam a configuração isolada do emulador', () => {
  for (const workflow of ['firestore-rules.yml', 'account-deletion-tests.yml']) {
    const content = fs.readFileSync(path.join(root, '.github', 'workflows', workflow), 'utf8');
    assert.match(content, /--config firebase\.emulator\.json/);
    assert.match(content, /firebase\.emulator\.json/);
  }
});
