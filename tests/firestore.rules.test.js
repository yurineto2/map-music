/**
 * Testes de contrato das regras Firestore do Map Music Pro.
 * Executar somente contra o emulador local:
 *   npm install
 *   npm run emulators:exec
 *
 * O projeto demo-* não aponta para o Firebase de produção.
 */

'use strict';

const assert = require('node:assert/strict');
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
  updateDoc,
  writeBatch
} = require('firebase/firestore');

const PROJECT_ID = 'demo-map-music-rules';
let testEnv;

before(async () => {
  const rules = fs.readFileSync(
    path.join(__dirname, '..', 'firestore.rules.txt'),
    'utf8'
  );
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  // Protected app features require an existing Firestore account with status ativo.
  // Seed ordinary active users for legacy feature tests; individual tests may
  // overwrite these profiles with pendente/bloqueado to verify denial.
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const uid of [
      'alice','bob','carol','host','hostA','hostB','outsider','mallory'
    ]) {
      await setDoc(doc(db, 'usuarios/' + uid), {
        uid, nome: uid, status: 'ativo'
      });
    }
  });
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

test('contas pendentes, bloqueadas ou sem perfil não acessam recursos protegidos', async () => {
  await seed('usuarios/pending-user', {
    uid: 'pending-user', nome: 'Pendente', status: 'pendente'
  });
  await seed('usuarios/blocked-user', {
    uid: 'blocked-user', nome: 'Bloqueado', status: 'bloqueado'
  });
  await seed('salas/1234', {
    codigo: '1234', hostUid: 'alice', hostNome: 'Alice',
    estado: '{}', ativa: true, onlineCount: 1,
    hostUltimoSinal: new Date()
  });

  const pending = dbFor('pending-user');
  const blocked = dbFor('blocked-user');
  const noProfile = dbFor('no-profile');

  await assertFails(getDoc(doc(pending, 'salas/1234')));
  await assertFails(setDoc(doc(pending, 'presenca/pending-user'), {
    uid: 'pending-user', nome: 'Pendente', instrumento: 'Voz',
    online: true, onlineEm: Date.now()
  }));
  await assertFails(getDoc(doc(blocked, 'perfis_publicos/alice')));
  await assertFails(setDoc(doc(blocked, 'chat_global/blocked-message'), {
    uid: 'blocked-user', nome: 'Bloqueado', instrumento: 'Voz',
    foto: '', texto: 'Não deve entrar', hora: '12:00'
  }));
  await assertFails(getDoc(doc(noProfile, 'salas/1234')));
});

test('claim antiga ativo não reabre pendente, bloqueado ou banido nas coleções de uso', async () => {
  for (const [uid, status] of [
    ['pending-claim', 'pendente'],
    ['blocked-claim', 'bloqueado'],
    ['banned-claim', 'banido']
  ]) {
    await seed('usuarios/' + uid, { uid, nome: uid, status });
    await seed('backups/' + uid, { musicas: '[]', eventos: '[]', total: 0, totalEventos: 0, updatedAt: 1 });
    await seed('estatisticas/' + uid, { uid, totalMusicas: 0, totalEventos: 0 });
    await seed('presenca/' + uid, { uid, nome: uid, instrumento: 'Voz', online: true, onlineEm: 1 });
    await seed('perfis_links/' + uid, { uid, link: 'https://example.com', atualizadoEm: 1 });
    await seed('notificacoes/' + uid + '_n1', {
      id: 'n1', para: uid, lida: false, tipo: 'admin_msg', origem: 'admin',
      titulo: 'Aviso', desc: 'Teste', criadoEm: 1
    });
    await seed('solicitacoes/alice_' + uid, {
      de: 'alice', deNome: 'Alice', deInst: 'Voz', para: uid,
      paraNome: uid, paraInst: 'Voz', status: 'aceito'
    });
  }
  await seed('perfis_publicos/alice', publicProfile('alice'));
  await seed('backups/alice', { musicas: '[]', eventos: '[]', total: 0, totalEventos: 0, updatedAt: 1 });
  await seed('salas_rede/4321', {
    codigo: '4321', hostUid: 'alice', hostNome: 'Alice', ativa: true,
    modo: 'rede', criadoEm: Date.now(), expiraEm: Date.now() + 60000,
    hostUltimoSinal: new Date()
  });
  await seed('setlists_publicos/bloqueado1', {
    uid: 'blocked-claim', nome: 'Não abre', data: '', criadoEm: 1, musicas: []
  });
  await seed('shows_voc/pending-claim-show', { ownerUid: 'pending-claim' });
  await seed('letras_voc/blocked-claim-letra', { ownerUid: 'blocked-claim' });

  for (const uid of ['pending-claim', 'blocked-claim', 'banned-claim']) {
    const db = dbFor(uid, { ativo: true, email_verified: true });
    // Só o próprio documento de status continua legível.
    await assertSucceeds(getDoc(doc(db, 'usuarios/' + uid)));
    await assertFails(getDoc(doc(db, 'backups/' + uid)));
    await assertFails(updateDoc(doc(db, 'backups/' + uid), { total: 1 }));
    await assertFails(getDoc(doc(db, 'estatisticas/' + uid)));
    await assertFails(getDoc(doc(db, 'presenca/' + uid)));
    await assertFails(getDoc(doc(db, 'perfis_links/' + uid)));
    await assertFails(getDoc(doc(db, 'perfis_publicos/alice')));
    await assertFails(getDocs(collection(db, 'perfis_publicos')));
    await assertFails(getDoc(doc(db, 'solicitacoes/alice_' + uid)));
    await assertFails(getDoc(doc(db, 'notificacoes/' + uid + '_n1')));
    await assertFails(getDoc(doc(db, 'salas_rede/4321')));
    await assertFails(getDocs(collection(db, 'chat_global')));
    await assertFails(setDoc(doc(db, 'chat_global/' + uid), {
      uid, nome: uid, instrumento: 'Voz', foto: '', texto: 'Não entra',
      hora: '12:00', _t: String(Date.now())
    }));
  }
  await assertFails(getDoc(doc(dbFor('pending-claim', { ativo: true }), 'shows_voc/pending-claim-show')));
  await assertFails(getDoc(doc(dbFor('blocked-claim', { ativo: true }), 'letras_voc/blocked-claim-letra')));
  await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(),
    'setlists_publicos/bloqueado1')));

  // Pendente conclui cadastro próprio; bloqueado não edita nem o perfil.
  const pending = dbFor('pending-claim', { ativo: true, email_verified: true });
  await assertSucceeds(updateDoc(doc(pending, 'usuarios/pending-claim'), {
    instrumento: 'Guitarra', atualizadoEm: Date.now()
  }));
  await assertSucceeds(setDoc(doc(pending, 'perfis_publicos/pending-claim'),
    publicProfile('pending-claim')));
  const blocked = dbFor('blocked-claim', { ativo: true, email_verified: true });
  await assertFails(updateDoc(doc(blocked, 'usuarios/blocked-claim'), {
    instrumento: 'Guitarra', atualizadoEm: Date.now()
  }));

  // Ativo atual e ADM sem documento próprio continuam sem quebra.
  const alice = dbFor('alice');
  await assertSucceeds(getDoc(doc(alice, 'backups/alice')));
  await assertSucceeds(setDoc(doc(alice, 'chat_global/alice-ok'), {
    uid: 'alice', nome: 'Alice', instrumento: 'Guitarra', foto: '',
    texto: 'Entra', hora: '12:00', _t: String(Date.now())
  }));
  const admin = dbFor('root-admin', { admin: true });
  await assertSucceeds(getDocs(collection(admin, 'usuarios')));
  await assertSucceeds(getDoc(doc(admin, 'backups/alice')));
  await assertSucceeds(setDoc(doc(admin, 'chat_global/admin-ok'), {
    uid: 'root-admin', nome: 'Admin', instrumento: 'Guitarra', foto: '',
    texto: 'ADM entra', hora: '12:00', _t: String(Date.now())
  }));
});

test('conta ativa permanece ativa mesmo com campo legado de expiração vencido', async () => {
  await seed('usuarios/permanent-user', {
    uid: 'permanent-user',
    nome: 'Conta permanente',
    status: 'ativo',
    chaveResgatadaId: 'f'.repeat(64),
    acessoExpiraEm: 1
  });
  const user = dbFor('permanent-user');
  await assertSucceeds(setDoc(doc(user, 'chat_global/permanent-message'), {
    uid: 'permanent-user',
    nome: 'Conta permanente',
    instrumento: 'Guitarra',
    foto: '',
    texto: 'Acesso permanente',
    hora: '12:00'
  }));
});

test('administrador só altera campos administrativos permitidos e não ativa pendente manualmente', async () => {
  await seed('usuarios/pending-admin-test', {
    uid: 'pending-admin-test', nome: 'Pendente', status: 'pendente'
  });
  await seed('usuarios/blocked-admin-test', {
    uid: 'blocked-admin-test', nome: 'Bloqueado', status: 'bloqueado',
    chaveResgatadaId: 'e'.repeat(64)
  });
  const admin = dbFor('root-admin', { admin: true });

  await assertFails(updateDoc(doc(admin, 'usuarios/pending-admin-test'), {
    nome: 'Nome adulterado'
  }));
  await assertFails(updateDoc(doc(admin, 'usuarios/pending-admin-test'), {
    status: 'ativo', statusEm: Date.now()
  }));
  await assertSucceeds(updateDoc(doc(admin, 'usuarios/pending-admin-test'), {
    status: 'bloqueado', statusEm: Date.now()
  }));
  await assertSucceeds(updateDoc(doc(admin, 'usuarios/blocked-admin-test'), {
    status: 'ativo', statusEm: Date.now()
  }));
});

test('usuário autenticado lê apenas o próprio documento privado', async () => {
  await seed('usuarios/alice', { uid: 'alice', nome: 'Alice', status: 'ativo' });
  await seed('usuarios/bob', { uid: 'bob', nome: 'Bob', status: 'ativo' });

  const alice = dbFor('alice');
  await assertSucceeds(getDoc(doc(alice, 'usuarios/alice')));
  await assertFails(getDoc(doc(alice, 'usuarios/bob')));
});

test('cadastro comum só pode criar conta pendente', async () => {
  const fresh = dbFor('fresh-user');
  await assertSucceeds(setDoc(doc(fresh, 'usuarios/fresh-user'), {
    uid: 'fresh-user',
    nome: 'Novo usuário',
    status: 'pendente'
  }));
  await assertFails(setDoc(doc(fresh, 'usuarios/evil'), {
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

test('usuário e administrador não podem apagar perfil privado diretamente pelo cliente', async () => {
  await seed('usuarios/alice', { uid: 'alice', nome: 'Alice', status: 'ativo' });
  const alice = dbFor('alice');
  const admin = dbFor('operator', { admin: true });
  await assertFails(deleteDoc(doc(alice, 'usuarios/alice')));
  await assertFails(deleteDoc(doc(admin, 'usuarios/alice')));
});

test('perfil público exige autenticação, mas não expõe dados privados', async () => {
  await seed('perfis_publicos/alice', publicProfile('alice'));
  const anonymous = testEnv.unauthenticatedContext().firestore();
  const alice = dbFor('alice');

  await assertFails(getDoc(doc(anonymous, 'perfis_publicos/alice')));
  await assertSucceeds(getDoc(doc(alice, 'perfis_publicos/alice')));
});

test('perfil público aceita campos de apresentação válidos e rejeita tipos ou tamanhos inválidos', async () => {
  const alice = dbFor('alice');
  await assertSucceeds(setDoc(doc(alice, 'perfis_publicos/alice'), publicProfile('alice', {
    nomeUsuario: 'alice',
    instrumento: 'Guitarra',
    profileId: '12345678',
    foto: null,
    fotoOffX: -12,
    fotoOffY: 8,
    fotoZoom: 100,
    bannerUrl: 'https://example.com/banner.jpg',
    bannerPosX: 50,
    bannerPosY: 50,
    bannerZoom: 100
  })));

  await assertFails(setDoc(doc(alice, 'perfis_publicos/alice'), publicProfile('alice', {
    nome: { inesperado: true }
  })));
  await assertFails(setDoc(doc(alice, 'perfis_publicos/alice'), publicProfile('alice', {
    instrumento: 'x'.repeat(61)
  })));
  await assertFails(setDoc(doc(alice, 'perfis_publicos/alice'), publicProfile('alice', {
    fotoOffX: 100001
  })));
  await assertFails(setDoc(doc(alice, 'perfis_publicos/alice'), publicProfile('alice', {
    campoPrivado: 'não permitido'
  })));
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
    onlineCount: 1,
    hostUltimoSinal: new Date()
  });
  await seed('solicitacoes/host_alice', {
    de: 'host',
    para: 'alice',
    status: 'aceito'
  });

  const alice = dbFor('alice');
  await assertSucceeds(setDoc(doc(alice, 'salas/1234/participantes/alice'), {
    uid: 'alice',
    nome: 'Alice',
    entrouEm: Date.now(),
    ultimoSinal: new Date()
  }));
  await assertFails(setDoc(doc(alice, 'salas/1234/participantes/bob'), {
    uid: 'bob',
    nome: 'Bob',
    entrouEm: Date.now(),
    ultimoSinal: new Date()
  }));
  const bob = dbFor('bob');
  await assertFails(setDoc(doc(bob, 'salas/1234/participantes/bob'), {
    uid: 'bob',
    nome: 'Bob',
    entrouEm: Date.now(),
    ultimoSinal: new Date()
  }));
});

test('somente anfitrião ou participante registrado pode listar participantes da sala', async () => {
  await seed('salas/1234', {
    codigo: '1234',
    hostUid: 'host',
    hostNome: 'Host',
    estado: '{}',
    ativa: true,
    onlineCount: 2,
    hostUltimoSinal: new Date()
  });
  await seed('salas/1234/participantes/alice', {
    uid: 'alice',
    nome: 'Alice',
    entrouEm: Date.now(),
    ultimoSinal: new Date()
  });

  const host = dbFor('host');
  const alice = dbFor('alice');
  const outsider = dbFor('outsider');
  const participants = collection(alice, 'salas/1234/participantes');

  await assertSucceeds(getDocs(collection(host, 'salas/1234/participantes')));
  await assertSucceeds(getDoc(doc(alice, 'salas/1234/participantes/alice')));
  await assertSucceeds(getDocs(participants));
  await assertFails(getDoc(doc(outsider, 'salas/1234/participantes/alice')));
  await assertFails(getDocs(collection(outsider, 'salas/1234/participantes')));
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

test('chat: ADM exclui qualquer mensagem, comum só a própria; resposta citando é aceita e validada', async () => {
  const alice = dbFor('alice');
  const bob = dbFor('bob');
  const admin = dbFor('root-admin', { admin: true });
  const baseMsg = {
    nome: 'Alice', instrumento: 'Voz', foto: '', hora: '18:00', _t: String(Date.now())
  };
  await assertSucceeds(setDoc(doc(alice, 'chat_global/msg-resp'), {
    ...baseMsg, uid: 'alice', texto: 'Amém!',
    resposta: { id: 'msg-orig', uid: 'bob', nome: 'Bob', texto: 'Deus é fiel' }
  }));
  // Citação inválida (texto gigante / campo extra) é recusada.
  await assertFails(setDoc(doc(alice, 'chat_global/msg-resp-ruim'), {
    ...baseMsg, uid: 'alice', texto: 'x',
    resposta: { id: 'msg-orig', uid: 'bob', nome: 'Bob', texto: 'x'.repeat(281) }
  }));
  await assertFails(deleteDoc(doc(bob, 'chat_global/msg-resp')));
  await assertSucceeds(deleteDoc(doc(admin, 'chat_global/msg-resp')));
});

test('Custom Claim admin permite listar usuários; usuário comum não', async () => {
  await seed('usuarios/alice', { uid: 'alice', nome: 'Alice', status: 'pendente' });

  const alice = dbFor('alice');
  const admin = dbFor('root-admin', { admin: true });

  await assertFails(getDocs(collection(alice, 'usuarios')));
  await assertSucceeds(getDocs(collection(admin, 'usuarios')));
  await assertFails(updateDoc(doc(admin, 'usuarios/alice'), {
    status: 'ativo',
    statusEm: Date.now()
  }));
  await assertSucceeds(updateDoc(doc(admin, 'usuarios/alice'), {
    status: 'bloqueado',
    statusEm: Date.now()
  }));
});

test('solicitação de amizade só pode ser criada pelo remetente autenticado', async () => {
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await assertSucceeds(setDoc(doc(alice, 'solicitacoes/alice_bob'), {
    de: 'alice',
    deNome: 'Alice',
    deInst: 'Voz',
    para: 'bob',
    paraNome: 'Bob',
    paraInst: 'Guitarra',
    status: 'pendente'
  }));
  await assertFails(setDoc(doc(alice, 'solicitacoes/bob_alice'), {
    de: 'bob',
    deNome: 'Bob',
    deInst: 'Guitarra',
    para: 'alice',
    paraNome: 'Alice',
    paraInst: 'Voz',
    status: 'pendente'
  }));
});

test('somente destinatário pode aceitar solicitação pendente', async () => {
  await seed('solicitacoes/alice_bob', {
    de: 'alice',
    deNome: 'Alice',
    deInst: 'Voz',
    para: 'bob',
    paraNome: 'Bob',
    paraInst: 'Guitarra',
    status: 'pendente'
  });
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await assertFails(updateDoc(doc(alice, 'solicitacoes/alice_bob'), { status: 'aceito' }));
  await assertSucceeds(updateDoc(doc(bob, 'solicitacoes/alice_bob'), { status: 'aceito' }));
  await assertFails(updateDoc(doc(bob, 'solicitacoes/alice_bob'), { status: 'pendente' }));
});

test('remetente pode reenviar solicitação recusada sem trocar participantes', async () => {
  await seed('solicitacoes/alice_bob', {
    de: 'alice',
    deNome: 'Alice',
    deInst: 'Voz',
    para: 'bob',
    paraNome: 'Bob',
    paraInst: 'Guitarra',
    status: 'recusado'
  });
  const alice = dbFor('alice');
  const mallory = dbFor('mallory');

  await assertSucceeds(updateDoc(doc(alice, 'solicitacoes/alice_bob'), {
    de: 'alice',
    deNome: 'Alice Atualizada',
    deInst: 'Voz',
    para: 'bob',
    paraNome: 'Bob',
    paraInst: 'Guitarra',
    status: 'pendente'
  }));
  await assertFails(updateDoc(doc(mallory, 'solicitacoes/alice_bob'), {
    de: 'mallory',
    deNome: 'Mallory',
    deInst: 'Voz',
    para: 'bob',
    paraNome: 'Bob',
    paraInst: 'Guitarra',
    status: 'pendente'
  }));
});

test('convite de sala exige amizade aceita e sala ativa pertencente ao remetente', async () => {
  await seed('salas/1234', {
    codigo: '1234',
    hostUid: 'alice',
    hostNome: 'Alice',
    estado: '{}',
    ativa: true,
    onlineCount: 1,
    hostUltimoSinal: new Date()
  });
  await seed('solicitacoes/alice_bob', { de: 'alice', para: 'bob', status: 'aceito' });

  const alice = dbFor('alice');
  const payload = {
    id: 'invite1',
    para: 'bob',
    lida: false,
    tipo: 'convite_sala',
    titulo: 'Alice convidou você',
    desc: 'Entre na sala 1234',
    criadoEm: Date.now(),
    codigo: '1234',
    de: 'alice',
    deNome: 'Alice'
  };
  await assertSucceeds(setDoc(doc(alice, 'notificacoes/bob_invite1'), payload));

  const unauthorized = { ...payload, id: 'invite2', para: 'carol' };
  await assertFails(setDoc(doc(alice, 'notificacoes/carol_invite2'), unauthorized));

  await seed('salas/5678', {
    codigo: '5678',
    hostUid: 'bob',
    hostNome: 'Bob',
    estado: '{}',
    ativa: true,
    onlineCount: 1,
    hostUltimoSinal: new Date()
  });
  const wrongRoom = { ...payload, id: 'invite3', codigo: '5678' };
  await assertFails(setDoc(doc(alice, 'notificacoes/bob_invite3'), wrongRoom));
});

test('notificação só pode ser consultada pelo destinatário', async () => {
  await seed('notificacoes/alice_notice1', {
    id: 'notice1',
    para: 'alice',
    lida: false,
    tipo: 'admin_msg',
    titulo: 'Aviso',
    desc: 'Mensagem de teste'
  });
  const alice = dbFor('alice');
  const bob = dbFor('bob');
  const anonymous = testEnv.unauthenticatedContext().firestore();

  await assertSucceeds(getDoc(doc(alice, 'notificacoes/alice_notice1')));
  await assertFails(getDoc(doc(bob, 'notificacoes/alice_notice1')));
  await assertFails(getDoc(doc(anonymous, 'notificacoes/alice_notice1')));
});

test('usuário só pode marcar sua própria notificação como lida', async () => {
  await seed('notificacoes/alice_notice2', {
    id: 'notice2',
    para: 'alice',
    lida: false,
    tipo: 'admin_msg',
    titulo: 'Aviso',
    desc: 'Mensagem de teste'
  });
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await assertSucceeds(updateDoc(doc(alice, 'notificacoes/alice_notice2'), { lida: true }));
  await assertFails(updateDoc(doc(bob, 'notificacoes/alice_notice2'), { lida: true }));
});

test('backup é privado e só pode ser alterado pelo proprietário', async () => {
  await seed('backups/alice', {
    musicas: '[]',
    total: 0,
    updatedAt: Date.now(),
    legadoAntigo: 'preservar'
  });
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await assertSucceeds(getDoc(doc(alice, 'backups/alice')));
  await assertFails(getDoc(doc(bob, 'backups/alice')));
  await assertFails(getDocs(collection(alice, 'backups')));
  await assertSucceeds(updateDoc(doc(alice, 'backups/alice'), { total: 1 }));
  await assertSucceeds(updateDoc(doc(alice, 'backups/alice'), { eventos: '[]' }));
  await assertFails(updateDoc(doc(bob, 'backups/alice'), { total: 99 }));
  await assertFails(updateDoc(doc(alice, 'backups/alice'), { segredo: 'não permitido' }));
  await assertFails(updateDoc(doc(alice, 'backups/alice'), { legadoAntigo: 'alterado' }));
});

test('estatística é privada, preserva campos antigos e restringe novas alterações', async () => {
  await seed('estatisticas/alice', {
    uid: 'alice',
    total: 10,
    totalMusicas: 10,
    totalEventos: 2,
    bpmMedio: 120,
    ultimaMusica: null
  });
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await assertSucceeds(getDoc(doc(alice, 'estatisticas/alice')));
  await assertFails(getDoc(doc(bob, 'estatisticas/alice')));
  await assertFails(updateDoc(doc(bob, 'estatisticas/alice'), { totalMusicas: 999 }));
  await assertSucceeds(updateDoc(doc(alice, 'estatisticas/alice'), { totalMusicas: 11 }));
  await assertFails(updateDoc(doc(alice, 'estatisticas/alice'), { campoInjetado: 'não permitido' }));
  await assertFails(setDoc(doc(alice, 'estatisticas/forged'), { uid: 'alice', campoInjetado: true }));
});

test('presença só é visível ao dono ou amigo aceito', async () => {
  await seed('presenca/alice', {
    uid: 'alice',
    nome: 'Alice',
    instrumento: 'Voz',
    online: true,
    onlineEm: Date.now()
  });
  await seed('solicitacoes/alice_bob', {
    de: 'alice',
    para: 'bob',
    status: 'aceito'
  });
  const alice = dbFor('alice');
  const bob = dbFor('bob');
  const carol = dbFor('carol');

  await assertSucceeds(getDoc(doc(alice, 'presenca/alice')));
  await assertSucceeds(getDoc(doc(bob, 'presenca/alice')));
  await assertFails(getDoc(doc(carol, 'presenca/alice')));
  await assertFails(getDocs(collection(bob, 'presenca')));
});

test('duas salas de anfitriões diferentes permanecem isoladas durante entradas e operações cruzadas', async () => {
  await seed('salas/1357', {
    codigo: '1357',
    hostUid: 'hostA',
    hostNome: 'Anfitrião A',
    estado: '{}',
    ativa: true,
    onlineCount: 1,
    hostUltimoSinal: new Date()
  });
  await seed('salas/2468', {
    codigo: '2468',
    hostUid: 'hostB',
    hostNome: 'Anfitrião B',
    estado: '{}',
    ativa: true,
    onlineCount: 1,
    hostUltimoSinal: new Date()
  });
  await seed('solicitacoes/hostA_alice', { de: 'hostA', para: 'alice', status: 'aceito' });
  await seed('solicitacoes/hostB_bob', { de: 'hostB', para: 'bob', status: 'aceito' });

  const hostA = dbFor('hostA');
  const hostB = dbFor('hostB');
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await assertSucceeds(setDoc(doc(alice, 'salas/1357/participantes/alice'), {
    uid: 'alice', nome: 'Alice', entrouEm: Date.now(),
    ultimoSinal: new Date()
  }));
  await assertSucceeds(setDoc(doc(bob, 'salas/2468/participantes/bob'), {
    uid: 'bob', nome: 'Bob', entrouEm: Date.now(),
    ultimoSinal: new Date()
  }));

  // Cada anfitrião e participante consulta somente sua própria sala.
  await assertSucceeds(getDocs(collection(hostA, 'salas/1357/participantes')));
  await assertSucceeds(getDocs(collection(alice, 'salas/1357/participantes')));
  await assertSucceeds(getDocs(collection(hostB, 'salas/2468/participantes')));
  await assertSucceeds(getDocs(collection(bob, 'salas/2468/participantes')));
  await assertFails(getDoc(doc(hostA, 'salas/2468')));
  await assertFails(getDocs(collection(alice, 'salas/2468/participantes')));
  await assertFails(getDoc(doc(hostB, 'salas/1357')));
  await assertFails(getDocs(collection(bob, 'salas/1357/participantes')));

  // Tentativas cruzadas não podem alterar nem apagar a sala do outro anfitrião.
  await assertFails(updateDoc(doc(hostA, 'salas/2468'), { ativa: false }));
  await assertFails(deleteDoc(doc(hostA, 'salas/2468')));
  await assertFails(deleteDoc(doc(alice, 'salas/2468/participantes/bob')));

  // Confirma que ambas as salas e suas presenças continuam intactas.
  const salaA = await getDoc(doc(hostA, 'salas/1357'));
  const salaB = await getDoc(doc(hostB, 'salas/2468'));
  const presencaAlice = await getDoc(doc(alice, 'salas/1357/participantes/alice'));
  const presencaBob = await getDoc(doc(bob, 'salas/2468/participantes/bob'));
  assert.equal(salaA.data().hostUid, 'hostA');
  assert.equal(salaB.data().hostUid, 'hostB');
  assert.equal(salaA.data().ativa, true);
  assert.equal(salaB.data().ativa, true);
  assert.equal(presencaAlice.exists(), true);
  assert.equal(presencaBob.exists(), true);
});

test('somente anfitrião pode alterar estado ou encerrar sala', async () => {
  await seed('salas/2468', {
    codigo: '2468',
    hostUid: 'alice',
    hostNome: 'Alice',
    estado: '{}',
    ativa: true,
    onlineCount: 1,
    hostUltimoSinal: new Date()
  });
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await seed('solicitacoes/alice_bob', { de: 'alice', para: 'bob', status: 'aceito' });
  const carol = dbFor('carol');

  await assertSucceeds(getDoc(doc(alice, 'salas/2468')));
  await assertSucceeds(getDoc(doc(bob, 'salas/2468')));
  await assertFails(getDoc(doc(carol, 'salas/2468')));
  await assertSucceeds(updateDoc(doc(alice, 'salas/2468'), { estado: '{"song":"x"}' }));
  await assertFails(updateDoc(doc(bob, 'salas/2468'), { ativa: false }));
  await assertFails(updateDoc(doc(alice, 'salas/2468'), { hostUid: 'bob' }));
  await assertFails(getDocs(collection(bob, 'salas')));
});

test('documentos de letras vocais exigem proprietário imutável', async () => {
  await seed('letras_voc/alice_song1', { ownerUid: 'alice', letra: 'Texto' });
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await assertSucceeds(getDoc(doc(alice, 'letras_voc/alice_song1')));
  await assertFails(getDoc(doc(bob, 'letras_voc/alice_song1')));
  await assertFails(updateDoc(doc(alice, 'letras_voc/alice_song1'), { ownerUid: 'bob' }));
});

test('música pública pode ser lida por link, mas só o dono pode editar', async () => {
  await seed('musicas_publicas/song12345', {
    uid: 'alice',
    nome: 'Canção',
    artista: 'Artista',
    bpm: 90,
    parts: [],
    criadoEm: Date.now()
  });
  const alice = dbFor('alice');
  const bob = dbFor('bob');
  const anonymous = testEnv.unauthenticatedContext().firestore();

  await assertSucceeds(getDoc(doc(anonymous, 'musicas_publicas/song12345')));
  await assertSucceeds(updateDoc(doc(alice, 'musicas_publicas/song12345'), { nome: 'Canção atualizada' }));
  await assertFails(updateDoc(doc(bob, 'musicas_publicas/song12345'), { nome: 'Alteração indevida' }));
  await assertFails(getDocs(collection(anonymous, 'musicas_publicas')));
});

test('coleções legadas desativadas permanecem inacessíveis', async () => {
  await seed('amigos/alice_bob', { uid: 'alice', amigoUid: 'bob' });
  await seed('links_seguros/token123', { uid: 'alice', token: 'token123' });
  const alice = dbFor('alice');
  const admin = dbFor('root-admin', { admin: true });

  await assertFails(getDoc(doc(alice, 'amigos/alice_bob')));
  await assertFails(getDoc(doc(alice, 'links_seguros/token123')));
  await assertFails(getDoc(doc(admin, 'links_seguros/token123')));
});

test('usuário não pode criar solicitação com campos administrativos extras', async () => {
  const alice = dbFor('alice');
  await assertFails(setDoc(doc(alice, 'solicitacoes/alice_bob'), {
    de: 'alice',
    deNome: 'Alice',
    deInst: 'Voz',
    para: 'bob',
    paraNome: 'Bob',
    paraInst: 'Guitarra',
    status: 'pendente',
    admin: true
  }));
});


function reservationWrite(nome, uid, criadoEm) {
  return {
    update: {
      name: `projects/${PROJECT_ID}/databases/(default)/documents/nomes_usuarios/${nome}`,
      fields: {
        uid: { stringValue: uid },
        criadoEm: { integerValue: String(criadoEm) }
      }
    },
    currentDocument: { exists: false }
  };
}

async function commitReservations(writes) {
  return fetch(
    `http://127.0.0.1:8080/v1/projects/${PROJECT_ID}/databases/(default)/documents:commit`,
    {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer owner',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ writes })
    }
  );
}

test('commit Firestore cria duas reservas de nome atomicamente no emulador', async () => {
  const response = await commitReservations([
    reservationWrite('alice', 'uid-alice', 1000),
    reservationWrite('bob', 'uid-bob', 2000)
  ]);

  assert.equal(response.ok, true, `commit falhou: ${response.status} ${await response.text()}`);

  let alice;
  let bob;
  await testEnv.withSecurityRulesDisabled(async context => {
    alice = await getDoc(doc(context.firestore(), 'nomes_usuarios/alice'));
    bob = await getDoc(doc(context.firestore(), 'nomes_usuarios/bob'));
  });

  assert.equal(alice.exists(), true);
  assert.equal(alice.data().uid, 'uid-alice');
  assert.equal(bob.exists(), true);
  assert.equal(bob.data().uid, 'uid-bob');
});

test('commit Firestore rejeita conflito sem gravar parcialmente outra reserva', async () => {
  await seed('nomes_usuarios/bob', { uid: 'uid-original', criadoEm: 500 });

  const response = await commitReservations([
    reservationWrite('alice', 'uid-alice', 1000),
    reservationWrite('bob', 'uid-novo', 2000)
  ]);

  assert.equal(response.ok, false, 'commit deveria falhar porque bob já existe');

  let alice;
  let bob;
  await testEnv.withSecurityRulesDisabled(async context => {
    alice = await getDoc(doc(context.firestore(), 'nomes_usuarios/alice'));
    bob = await getDoc(doc(context.firestore(), 'nomes_usuarios/bob'));
  });

  assert.equal(alice.exists(), false, 'alice não pode ser criada parcialmente');
  assert.equal(bob.exists(), true);
  assert.equal(bob.data().uid, 'uid-original', 'a reserva preexistente deve permanecer intacta');
});


test('chave de ativação é criada pelo ADM vinculada ao UID e só pode ser lida pelo titular', async () => {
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
});

test('ativação exige consumo da chave e atualização da conta no mesmo commit', async () => {
  await seed('usuarios/alice', {
    uid: 'alice', nome: 'Alice', status: 'pendente', chaveAtivacaoId: 'b'.repeat(64)
  });
  await seed('chaves_ativacao/' + 'b'.repeat(64), {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'root-admin'
  });
  const alice = dbFor('alice', { email_verified: true });

  // Alterar somente o status não concede acesso.
  await assertFails(updateDoc(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(), chaveResgatadaId: 'b'.repeat(64)
  }));

  // A chave e o perfil mudam atomicamente: os dois documentos validam getAfter().
  const batch = writeBatch(alice);
  batch.update(doc(alice, 'chaves_ativacao/' + 'b'.repeat(64),), {
    usada: true, usadaEm: Date.now()
  });
  batch.update(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(),
    chaveResgatadaId: 'b'.repeat(64), atualizadoEm: Date.now()
  });
  await assertSucceeds(batch.commit());

  const profile = await getDoc(doc(alice, 'usuarios/alice'));
  const key = await getDoc(doc(alice, 'chaves_ativacao/' + 'b'.repeat(64)));
  assert.equal(profile.data().status, 'ativo');
  assert.equal(key.data().usada, true);

  // A mesma chave não pode ser consumida novamente.
  const replay = writeBatch(alice);
  replay.update(doc(alice, 'chaves_ativacao/' + 'b'.repeat(64)), {
    usada: true, usadaEm: Date.now()
  });
  replay.update(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(),
    chaveResgatadaId: 'b'.repeat(64), atualizadoEm: Date.now()
  });
  await assertFails(replay.commit());
});

test('chave regenerada invalida a anterior e desbloqueio não ativa conta pendente', async () => {
  await seed('usuarios/alice', {
    uid: 'alice', nome: 'Alice', status: 'pendente', chaveAtivacaoId: 'c'.repeat(64)
  });
  await seed('chaves_ativacao/' + 'c'.repeat(64), {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'root-admin'
  });
  const admin = dbFor('root-admin', { admin: true });
  const alice = dbFor('alice', { email_verified: true });

  const regen = writeBatch(admin);
  regen.set(doc(admin, 'chaves_ativacao/' + 'd'.repeat(64)), {
    uid: 'alice', usada: false, criadaEm: Date.now(), criadaPor: 'root-admin'
  });
  regen.update(doc(admin, 'usuarios/alice'), { chaveAtivacaoId: 'd'.repeat(64) });
  await assertSucceeds(regen.commit());

  const stale = writeBatch(alice);
  stale.update(doc(alice, 'chaves_ativacao/' + 'c'.repeat(64)), {
    usada: true, usadaEm: Date.now()
  });
  stale.update(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(),
    chaveResgatadaId: 'c'.repeat(64), atualizadoEm: Date.now()
  });
  await assertFails(stale.commit());

  await assertFails(updateDoc(doc(admin, 'usuarios/alice'), {
    status: 'ativo', statusEm: Date.now()
  }));
});

test('entrega de chave no app: só ADM cria e só destinatário pendente lê', async () => {
  await seed('usuarios/alice', { uid: 'alice', nome: 'Alice', status: 'pendente' });
  await seed('usuarios/bob', { uid: 'bob', nome: 'Bob', status: 'pendente' });
  const admin = dbFor('root-admin', { admin: true });
  const alice = dbFor('alice', { email_verified: true });
  const bob = dbFor('bob', { email_verified: true });
  const keyId = 'e'.repeat(64);
  const agora = Date.now();
  const expiraEm = agora + 7 * 24 * 60 * 60 * 1000;

  const batch = writeBatch(admin);
  batch.set(doc(admin, 'chaves_ativacao/' + keyId), {
    uid: 'alice', usada: false, criadaEm: agora, expiraEm, criadaPor: 'root-admin'
  });
  batch.update(doc(admin, 'usuarios/alice'), { chaveAtivacaoId: keyId });
  batch.set(doc(admin, 'entregas_chave/alice'), {
    uid: 'alice', chave: 'a'.repeat(48), chaveId: keyId,
    criadaEm: agora, expiraEm, criadaPor: 'root-admin'
  });
  await assertSucceeds(batch.commit());

  await assertSucceeds(getDoc(doc(alice, 'entregas_chave/alice')));
  await assertFails(getDoc(doc(bob, 'entregas_chave/alice')));
  await assertFails(getDocs(collection(alice, 'entregas_chave')));
  // Destinatário não cria nem altera a própria entrega.
  await assertFails(setDoc(doc(alice, 'entregas_chave/alice'), {
    uid: 'alice', chave: 'b'.repeat(48), chaveId: keyId,
    criadaEm: agora, expiraEm, criadaPor: 'alice'
  }));
  // Resgate apaga a entrega no mesmo commit que ativa.
  const redeem = writeBatch(alice);
  redeem.update(doc(alice, 'chaves_ativacao/' + keyId), { usada: true, usadaEm: Date.now() });
  redeem.update(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(), chaveResgatadaId: keyId, atualizadoEm: Date.now()
  });
  redeem.delete(doc(alice, 'entregas_chave/alice'));
  await assertSucceeds(redeem.commit());
  const entrega = await getDoc(doc(admin, 'entregas_chave/alice'));
  assert.equal(entrega.exists(), false);
});

test('chave expirada não resgata e entrega expirada pode ser apagada pelo dono', async () => {
  const keyId = 'f'.repeat(64);
  const ontem = Date.now() - 24 * 60 * 60 * 1000;
  await seed('usuarios/alice', {
    uid: 'alice', nome: 'Alice', status: 'pendente', chaveAtivacaoId: keyId
  });
  await seed('chaves_ativacao/' + keyId, {
    uid: 'alice', usada: false, criadaEm: ontem - 7 * 24 * 60 * 60 * 1000,
    expiraEm: ontem, criadaPor: 'root-admin'
  });
  await seed('entregas_chave/alice', {
    uid: 'alice', chave: 'c'.repeat(48), chaveId: keyId,
    criadaEm: ontem - 7 * 24 * 60 * 60 * 1000, expiraEm: ontem, criadaPor: 'root-admin'
  });
  const alice = dbFor('alice', { email_verified: true });
  const redeem = writeBatch(alice);
  redeem.update(doc(alice, 'chaves_ativacao/' + keyId), { usada: true, usadaEm: Date.now() });
  redeem.update(doc(alice, 'usuarios/alice'), {
    status: 'ativo', ativadoEm: Date.now(), chaveResgatadaId: keyId, atualizadoEm: Date.now()
  });
  await assertFails(redeem.commit());
  await assertSucceeds(deleteDoc(doc(alice, 'entregas_chave/alice')));
});
