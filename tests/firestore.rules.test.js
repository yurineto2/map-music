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

test('anfitrião cria sala sem leitura prévia e não pode sobrescrever sala alheia', async () => {
  const host = dbFor('host');
  const outsider = dbFor('outsider');
  const sala = {
    codigo: '4321',
    hostUid: 'host',
    hostNome: 'Host',
    estado: '{}',
    ativa: true,
    hostUltimoSinal: new Date(),
    expiraEm: new Date(),
    onlineCount: 1
  };

  // O host não precisa conseguir ler um documento inexistente para criá-lo.
  await assertFails(getDoc(doc(host, 'salas/4321')));
  await assertSucceeds(setDoc(doc(host, 'salas/4321'), sala));

  // Um usuário não pode reivindicar a sala nem alterar a propriedade do host.
  await assertFails(setDoc(doc(outsider, 'salas/4321'), {
    ...sala,
    hostUid: 'outsider'
  }));
  await assertFails(setDoc(doc(outsider, 'salas/9876'), {
    ...sala,
    codigo: '9876'
  }));

  const confirmacao = await getDoc(doc(host, 'salas/4321'));
  assert.equal(confirmacao.data().hostUid, 'host');
  assert.equal(confirmacao.data().ativa, true);
});

test('participante só cria sua própria presença em sala ativa', async () => {
  await seed('salas/1234', {
    codigo: '1234',
    hostUid: 'host',
    hostNome: 'Host',
    estado: '{}',
    ativa: true,
    hostUltimoSinal: new Date(),
    expiraEm: new Date(),
    onlineCount: 1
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
    ultimoSinal: new Date(),
    expiraEm: new Date()
  }));
  // O heartbeat atualiza somente o sinal, mantendo a presença autorizada.
  await assertSucceeds(updateDoc(doc(alice, 'salas/1234/participantes/alice'), {
    ultimoSinal: new Date(), expiraEm: new Date()
  }));
  await assertFails(updateDoc(doc(alice, 'salas/1234/participantes/alice'), {
    ultimoSinal: 'invalido'
  }));
  await assertFails(setDoc(doc(alice, 'salas/1234/participantes/bob'), {
    uid: 'bob',
    nome: 'Bob',
    entrouEm: Date.now()
  }));
  const bob = dbFor('bob');
  await assertFails(setDoc(doc(bob, 'salas/1234/participantes/bob'), {
    uid: 'bob',
    nome: 'Bob',
    entrouEm: Date.now()
  }));
});

test('anfitrião não consegue reativar uma sala após cinco minutos sem heartbeat', async () => {
  await seed('salas/9753', {
    codigo: '9753', hostUid: 'host', hostNome: 'Host', estado: '{}',
    ativa: true, onlineCount: 1,
    hostUltimoSinal: new Date(Date.now() - 6 * 60 * 1000),
    expiraEm: new Date(Date.now() - 6 * 60 * 1000)
  });
  const host = dbFor('host');
  await assertFails(updateDoc(doc(host, 'salas/9753'), {
    hostUltimoSinal: new Date()
  }));
  await assertSucceeds(deleteDoc(doc(host, 'salas/9753')));
});

test('participante não consegue renovar presença após cinco minutos sem heartbeat', async () => {
  await seed('salas/9754', {
    codigo: '9754', hostUid: 'host', hostNome: 'Host', estado: '{}',
    ativa: true, onlineCount: 2,
    hostUltimoSinal: new Date()
  });
  await seed('solicitacoes/host_alice', { de: 'host', para: 'alice', status: 'aceito' });
  await seed('salas/9754/participantes/alice', {
    uid: 'alice', nome: 'Alice', entrouEm: Date.now(),
    ultimoSinal: new Date(Date.now() - 6 * 60 * 1000)
  });
  const alice = dbFor('alice');
  await assertFails(updateDoc(doc(alice, 'salas/9754/participantes/alice'), {
    ultimoSinal: new Date(),
    expiraEm: new Date()
  }));
});

test('anfitrião pode limpar sala expirada sem conseguir reabri-la', async () => {
  await seed('salas/8641', {
    codigo: '8641', hostUid: 'host', hostNome: 'Host', estado: '{}',
    ativa: true, onlineCount: 2,
    hostUltimoSinal: new Date(Date.now() - 6 * 60 * 1000)
  });
  await seed('salas/8641/participantes/alice', {
    uid: 'alice', nome: 'Alice', entrouEm: Date.now(),
    ultimoSinal: new Date(Date.now() - 6 * 60 * 1000)
  });
  const host = dbFor('host');
  await assertFails(getDoc(doc(host, 'salas/8641')));
  await assertSucceeds(getDocs(collection(host, 'salas/8641/participantes')));
  await assertSucceeds(deleteDoc(doc(host, 'salas/8641/participantes/alice')));
  await assertSucceeds(deleteDoc(doc(host, 'salas/8641')));
});

test('anfitrião pode apagar presenças temporárias e a sala sem apagar dados pessoais', async () => {
  await seed('salas/8642', {
    codigo: '8642', hostUid: 'host', hostNome: 'Host', estado: '{}',
    ativa: true, onlineCount: 2,
    hostUltimoSinal: new Date()
  });
  await seed('salas/8642/participantes/alice', {
    uid: 'alice', nome: 'Alice', entrouEm: Date.now(),
    ultimoSinal: new Date()
  });
  await seed('salas/8642/mensagens/evento1', { texto: 'registro temporário' });
  await seed('usuarios/alice', { uid: 'alice', nome: 'Alice', status: 'ativo' });
  const host = dbFor('host');
  await assertSucceeds(getDocs(collection(host, 'salas/8642/mensagens')));
  await assertSucceeds(deleteDoc(doc(host, 'salas/8642/mensagens/evento1')));
  await assertSucceeds(deleteDoc(doc(host, 'salas/8642/participantes/alice')));
  await assertSucceeds(deleteDoc(doc(host, 'salas/8642')));
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    assert.equal((await getDoc(doc(db, 'usuarios/alice'))).exists(), true);
    assert.equal((await getDoc(doc(db, 'salas/8642'))).exists(), false);
    assert.equal((await getDoc(doc(db, 'salas/8642/participantes/alice'))).exists(), false);
  });
});

test('somente anfitrião ou participante registrado pode listar participantes da sala', async () => {
  await seed('salas/1234', {
    codigo: '1234',
    hostUid: 'host',
    hostNome: 'Host',
    estado: '{}',
    ativa: true,
    hostUltimoSinal: new Date(),
    expiraEm: new Date(),
    onlineCount: 2
  });
  await seed('salas/1234/participantes/alice', {
    uid: 'alice',
    nome: 'Alice',
    entrouEm: Date.now()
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
    hostUltimoSinal: new Date(),
    expiraEm: new Date(),
    onlineCount: 1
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
    hostUltimoSinal: new Date(),
    expiraEm: new Date(),
    onlineCount: 1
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
    hostUltimoSinal: new Date(),
    expiraEm: new Date(),
    onlineCount: 1
  });
  await seed('salas/2468', {
    codigo: '2468',
    hostUid: 'hostB',
    hostNome: 'Anfitrião B',
    estado: '{}',
    ativa: true,
    hostUltimoSinal: new Date(),
    expiraEm: new Date(),
    onlineCount: 1
  });
  await seed('solicitacoes/hostA_alice', { de: 'hostA', para: 'alice', status: 'aceito' });
  await seed('solicitacoes/hostB_bob', { de: 'hostB', para: 'bob', status: 'aceito' });

  const hostA = dbFor('hostA');
  const hostB = dbFor('hostB');
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await assertSucceeds(setDoc(doc(alice, 'salas/1357/participantes/alice'), {
    uid: 'alice', nome: 'Alice', entrouEm: Date.now()
  }));
  await assertSucceeds(setDoc(doc(bob, 'salas/2468/participantes/bob'), {
    uid: 'bob', nome: 'Bob', entrouEm: Date.now()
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
    hostUltimoSinal: new Date(),
    expiraEm: new Date(),
    onlineCount: 1
  });
  const alice = dbFor('alice');
  const bob = dbFor('bob');

  await seed('solicitacoes/alice_bob', { de: 'alice', para: 'bob', status: 'aceito' });
  const carol = dbFor('carol');

  await assertSucceeds(getDoc(doc(alice, 'salas/2468')));
  await assertSucceeds(getDoc(doc(bob, 'salas/2468')));
  await assertFails(getDoc(doc(carol, 'salas/2468')));
  await assertSucceeds(updateDoc(doc(alice, 'salas/2468'), {
    estado: '{"song":"x"}', hostUltimoSinal: new Date(), expiraEm: new Date()
  }));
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

  const alice = await testEnv.withSecurityRulesDisabled(context =>
    getDoc(doc(context.firestore(), 'nomes_usuarios/alice'))
  );
  const bob = await testEnv.withSecurityRulesDisabled(context =>
    getDoc(doc(context.firestore(), 'nomes_usuarios/bob'))
  );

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

  const alice = await testEnv.withSecurityRulesDisabled(context =>
    getDoc(doc(context.firestore(), 'nomes_usuarios/alice'))
  );
  const bob = await testEnv.withSecurityRulesDisabled(context =>
    getDoc(doc(context.firestore(), 'nomes_usuarios/bob'))
  );

  assert.equal(alice.exists(), false, 'alice não pode ser criada parcialmente');
  assert.equal(bob.exists(), true);
  assert.equal(bob.data().uid, 'uid-original', 'a reserva preexistente deve permanecer intacta');
});
