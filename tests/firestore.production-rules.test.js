/**
 * Testes das regras de produção preparadas em firestore.rules
 * (base: regras publicadas coladas pelo usuário em 2026-12-13,
 * acrescidas somente do caminho de resgate da chave de ativação).
 * Executar somente contra o emulador local:
 *   npm run emulators:exec
 */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { before, after, beforeEach, test } = require('node:test');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} = require('@firebase/rules-unit-testing');
const {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch
} = require('firebase/firestore');

const PROJECT_ID = 'demo-map-music-rules';
let testEnv;

before(async () => {
  const rules = fs.readFileSync(
    path.join(__dirname, '..', 'firestore.rules'),
    'utf8'
  );
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

function dbFor(uid, claims) {
  return testEnv.authenticatedContext(uid, claims || {}).firestore();
}

async function seed(pathName, data) {
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), pathName), data);
  });
}

test('produção: admin gera chave vinculada à conta pendente; só o titular lê', async () => {
  await seed('usuarios/alice', { uid: 'alice', nome: 'Alice', status: 'pendente' });
  const admin = dbFor('root-admin', { admin: true });
  const alice = dbFor('alice');
  const bob = dbFor('bob');
  const keyId = 'a'.repeat(64);

  const batch = writeBatch(admin);
  batch.set(doc(admin, 'chaves_ativacao/' + keyId), {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'root-admin'
  });
  batch.update(doc(admin, 'usuarios/alice'), { chaveAtivacaoId: keyId });
  await assertSucceeds(batch.commit());

  await assertSucceeds(getDoc(doc(alice, 'chaves_ativacao/' + keyId)));
  await assertFails(getDoc(doc(bob, 'chaves_ativacao/' + keyId)));
  await assertFails(getDocs(collection(alice, 'chaves_ativacao')));

  // Usuário comum não cria chave para si mesmo.
  await assertFails(setDoc(doc(alice, 'chaves_ativacao/' + 'e'.repeat(64)), {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'alice'
  }));
});

test('produção: resgate válido consome a chave e ativa no mesmo commit', async () => {
  const keyId = 'b'.repeat(64);
  await seed('usuarios/alice', {
    uid: 'alice', nome: 'Alice', status: 'pendente', chaveAtivacaoId: keyId
  });
  await seed('chaves_ativacao/' + keyId, {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'root-admin'
  });
  const alice = dbFor('alice', { email_verified: true });

  const batch = writeBatch(alice);
  batch.update(doc(alice, 'chaves_ativacao/' + keyId), {
    usada: true, usadaEm: Date.now()
  });
  batch.update(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(),
    chaveResgatadaId: keyId, atualizadoEm: Date.now()
  });
  await assertSucceeds(batch.commit());

  const profile = await getDoc(doc(alice, 'usuarios/alice'));
  assert.equal(profile.data().status, 'ativo');
});

test('produção: autoativação sem consumir chave é negada', async () => {
  const keyId = 'b'.repeat(64);
  await seed('usuarios/alice', {
    uid: 'alice', nome: 'Alice', status: 'pendente', chaveAtivacaoId: keyId
  });
  await seed('chaves_ativacao/' + keyId, {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'root-admin'
  });
  const alice = dbFor('alice');

  // Só mudar o status, sem marcar a chave como usada.
  await assertFails(updateDoc(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(), chaveResgatadaId: keyId
  }));

  // Sem chave nenhuma atribuída.
  await seed('usuarios/carol', { uid: 'carol', nome: 'Carol', status: 'pendente' });
  const carol = dbFor('carol');
  await assertFails(updateDoc(doc(carol, 'usuarios/carol'), {
    status: 'ativo', ativadoEm: Date.now(), chaveResgatadaId: keyId
  }));
});

test('produção: reuso de chave já usada é negado', async () => {
  const keyId = 'b'.repeat(64);
  await seed('usuarios/alice', {
    uid: 'alice', nome: 'Alice', status: 'pendente', chaveAtivacaoId: keyId
  });
  await seed('chaves_ativacao/' + keyId, {
    uid: 'alice', usada: true, criadaEm: Date.now(),
    criadaPor: 'root-admin', usadaEm: Date.now()
  });
  const alice = dbFor('alice');

  const batch = writeBatch(alice);
  batch.update(doc(alice, 'chaves_ativacao/' + keyId), {
    usada: true, usadaEm: Date.now()
  });
  batch.update(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(),
    chaveResgatadaId: keyId, atualizadoEm: Date.now()
  });
  await assertFails(batch.commit());
});

test('produção: chave de outro usuário não ativa a conta', async () => {
  const keyId = 'c'.repeat(64);
  await seed('usuarios/alice', {
    uid: 'alice', nome: 'Alice', status: 'pendente', chaveAtivacaoId: keyId
  });
  await seed('usuarios/bob', {
    uid: 'bob', nome: 'Bob', status: 'pendente', chaveAtivacaoId: keyId
  });
  await seed('chaves_ativacao/' + keyId, {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'root-admin'
  });
  const bob = dbFor('bob');

  const batch = writeBatch(bob);
  batch.update(doc(bob, 'chaves_ativacao/' + keyId), {
    usada: true, usadaEm: Date.now()
  });
  batch.update(doc(bob, 'usuarios/bob'), {
    status: 'ativo', ativadoEm: Date.now(),
    chaveResgatadaId: keyId, atualizadoEm: Date.now()
  });
  await assertFails(batch.commit());
});

test('produção: chave substituída não resgata mais', async () => {
  const oldKey = 'c'.repeat(64);
  const newKey = 'd'.repeat(64);
  await seed('usuarios/alice', {
    uid: 'alice', nome: 'Alice', status: 'pendente', chaveAtivacaoId: newKey
  });
  await seed('chaves_ativacao/' + oldKey, {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'root-admin'
  });
  await seed('chaves_ativacao/' + newKey, {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'root-admin'
  });
  const alice = dbFor('alice');

  const batch = writeBatch(alice);
  batch.update(doc(alice, 'chaves_ativacao/' + oldKey), {
    usada: true, usadaEm: Date.now()
  });
  batch.update(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(),
    chaveResgatadaId: oldKey, atualizadoEm: Date.now()
  });
  await assertFails(batch.commit());
});

test('produção: resgate sem e-mail confirmado é negado', async () => {
  const keyId = 'f'.repeat(64);
  await seed('usuarios/alice', {
    uid: 'alice', nome: 'Alice', status: 'pendente', chaveAtivacaoId: keyId
  });
  await seed('chaves_ativacao/' + keyId, {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'root-admin'
  });
  const alice = dbFor('alice'); // sem email_verified no token

  const batch = writeBatch(alice);
  batch.update(doc(alice, 'chaves_ativacao/' + keyId), {
    usada: true, usadaEm: Date.now()
  });
  batch.update(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(),
    chaveResgatadaId: keyId, atualizadoEm: Date.now()
  });
  await assertFails(batch.commit());
});
