/**
 * Testes de contrato das regras Firestore do Map Music Pro.
 * Executar somente contra o emulador local:
 *   npm install
 *   npm run emulators:exec
 *
 * O projeto demo-* não aponta para o Firebase de produção.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  before,
  after,
  beforeEach,
  test
} = require('node:test');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} = require('@firebase/rules-unit-testing');
const {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc
} = require('firebase/firestore');

const PROJECT_ID = 'demo-map-music-rules';
let testEnv;

before(async () => {
  const rules = fs.readFileSync(
    path.join(__dirname, '..', 'firestore.rules.draft'),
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

function publicProfile(uid, extra) {
  return Object.assign({
    uid,
    nome: 'Músico',
    nomeLower: 'músico',
    atualizadoEm: Date.now()
  }, extra || {});
}

async function seed(pathName, data) {
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), pathName), data);
  });
}

test('usuário não autenticado não lê perfis privados', async () => {
  await seed('usuarios/alice', { uid: 'alice', nome: 'Alice', status: 'ativo' });
  const db = testEnv.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, 'usuarios/alice')));
});

test('usuário autenticado lê apenas o próprio documento privado', async () => {
  await seed('usuarios/alice', { uid: 'alice', nome: 'Alice', status: 'ativo' });
  await seed('usuarios/bob', { uid: 'bob', nome: 'Bob', status: 'ativo' });

  const alice = dbFor('alice');
  await assertSucceeds(getDoc(doc(alice, 'usuarios/alice')));
  await assertFails(getDoc(doc(alice, 'usuarios/bob')));
});

test('cadastro comum só pode criar conta pendente', async () => {
  const alice = dbFor('alice');
  await assertSucceeds(setDoc(doc(alice, 'usuarios/alice'), {
    uid: 'alice',
    nome: 'Alice',
    status: 'pendente'
  }));
  await assertFails(setDoc(doc(alice, 'usuarios/evil'), {
    uid: 'evil',
    nome: 'Conta indevida',
    status: 'ativo'
  }));
});

test('usuário não pode alterar o próprio status', async () => {
  await seed('usuarios/alice', { uid: 'alice', nome: 'Alice', status: 'pendente' });
  const alice = dbFor('alice');
  await assertFails(updateDoc(doc(alice, 'usuarios/alice'), { status: 'ativo' }));
});

test('perfil público exige autenticação, mas não expõe dados privados', async () => {
  await seed('perfis_publicos/alice', publicProfile('alice'));
  const anonymous = testEnv.unauthenticatedContext().firestore();
  const alice = dbFor('alice');

  await assertFails(getDoc(doc(anonymous, 'perfis_publicos/alice')));
  await assertSucceeds(getDoc(doc(alice, 'perfis_publicos/alice')));
});

test('link social só pode ser lido pelo dono ou amigo aceito', async () => {
  await seed('perfis_links/alice', {
    uid: 'alice',
    link: 'https://example.com/alice',
    atualizadoEm: Date.now()
  });
  await seed('solicitacoes/alice_bob', {
    de: 'alice',
    para: 'bob',
    status: 'aceito'
  });

  const alice = dbFor('alice');
  const bob = dbFor('bob');
  const carol = dbFor('carol');

  await assertSucceeds(getDoc(doc(alice, 'perfis_links/alice')));
  await assertSucceeds(getDoc(doc(bob, 'perfis_links/alice')));
  await assertFails(getDoc(doc(carol, 'perfis_links/alice')));
});

test('compartilhamento público permite leitura individual sem autenticação, não listagem', async () => {
  await seed('setlists_publicos/abcd1234', {
    uid: 'alice',
    nome: 'Setlist',
    data: '2026-12-04',
    criadoEm: Date.now(),
    musicas: []
  });
  const anonymous = testEnv.unauthenticatedContext().firestore();

  await assertSucceeds(getDoc(doc(anonymous, 'setlists_publicos/abcd1234')));
  await assertFails(getDocs(collection(anonymous, 'setlists_publicos')));
});

test('proprietário não pode transferir shows_voc para outro UID', async () => {
  await seed('shows_voc/alice_show1', {
    ownerUid: 'alice',
    nome: 'Show'
  });
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await assertFails(updateDoc(doc(alice, 'shows_voc/alice_show1'), {
    ownerUid: 'bob'
  }));
  await assertFails(getDoc(doc(bob, 'shows_voc/alice_show1')));
});

test('participante só cria sua própria presença em sala ativa', async () => {
  await seed('salas/1234', {
    codigo: '1234',
    hostUid: 'host',
    hostNome: 'Host',
    estado: '{}',
    ativa: true,
    onlineCount: 1
  });

  const alice = dbFor('alice');
  await assertSucceeds(setDoc(doc(alice, 'salas/1234/participantes/alice'), {
    uid: 'alice',
    nome: 'Alice',
    entrouEm: Date.now()
  }));
  await assertFails(setDoc(doc(alice, 'salas/1234/participantes/bob'), {
    uid: 'bob',
    nome: 'Bob',
    entrouEm: Date.now()
  }));
});

test('mensagem do chat deve identificar o autor e não pode ser alterada', async () => {
  const alice = dbFor('alice');
  const bob = dbFor('bob');
  const message = doc(alice, 'chat_global/msg-1');

  await assertSucceeds(setDoc(message, {
    uid: 'alice',
    nome: 'Alice',
    instrumento: 'Voz',
    foto: '',
    texto: 'Olá',
    hora: '18:00',
    _t: String(Date.now())
  }));
  await assertFails(deleteDoc(doc(bob, 'chat_global/msg-1')));
  await assertSucceeds(deleteDoc(message));
});

test('Custom Claim admin permite listar usuários; usuário comum não', async () => {
  await seed('usuarios/alice', { uid: 'alice', nome: 'Alice', status: 'pendente' });

  const alice = dbFor('alice');
  const admin = dbFor('root-admin', { admin: true });

  await assertFails(getDocs(collection(alice, 'usuarios')));
  await assertSucceeds(getDocs(collection(admin, 'usuarios')));
  await assertSucceeds(updateDoc(doc(admin, 'usuarios/alice'), {
    status: 'ativo',
    statusEm: Date.now()
  }));
});
