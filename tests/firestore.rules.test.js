const { test, before, after, beforeEach } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} = require('@firebase/rules-unit-testing');
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc,
  collection, addDoc, query, where, getDocs
} = require('firebase/firestore');

const PROJECT_ID = 'map-music-eb8aa';
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: '127.0.0.1',
      port: 8085,
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8')
    }
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'usuarios/alice'), { uid: 'alice', email: 'alice@example.test', status: 'ativo' });
    await setDoc(doc(db, 'usuarios/bob'), { uid: 'bob', email: 'bob@example.test', status: 'ativo' });
    await setDoc(doc(db, 'perfis_publicos/alice'), { uid: 'alice', nome: 'Alice', nomeLower: 'alice' });
    await setDoc(doc(db, 'backups/alice'), { uid: 'alice', musicas: '[]' });
    await setDoc(doc(db, 'setlists_publicos/demo'), { ownerUid: 'alice', nome: 'Setlist público' });
    await setDoc(doc(db, 'chat_global/msg-alice'), { uid: 'alice', texto: 'Olá' });
    await setDoc(doc(db, 'salas/1234'), {
      codigo: '1234', hostUid: 'alice', ativa: true, estado: '{}',
      onlineCount: 1, viewers: {}
    });
    await setDoc(doc(db, 'salas/5678'), {
      codigo: '5678', hostUid: 'alice', ativa: true, estado: '{}',
      onlineCount: 2, viewers: { bob: 'Bob' }
    });
    await setDoc(doc(db, 'salas/12345678'), {
      codigo: '12345678', hostUid: 'alice', ativa: true, estado: '{}',
      onlineCount: 1, viewers: {}
    });
  });
});

function db(uid, claims) {
  return testEnv.authenticatedContext(uid, claims || {}).firestore();
}

test('status pendente e acesso expirado bloqueiam operações do aplicativo', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'usuarios/pendente'), {
      uid: 'pendente', status: 'pendente'
    });
    await setDoc(doc(ctx.firestore(), 'usuarios/expirado'), {
      uid: 'expirado', status: 'ativo', acessoExpiraEm: 1
    });
    await setDoc(doc(ctx.firestore(), 'perfis_publicos/pendente'), {
      uid: 'pendente', nome: 'Conta em análise'
    });
  });
  await assertSucceeds(getDoc(doc(db('pendente'), 'usuarios/pendente')));
  await assertSucceeds(getDoc(doc(db('pendente'), 'perfis_publicos/pendente')));
  await assertFails(getDoc(doc(db('pendente'), 'perfis_publicos/alice')));
  await assertFails(addDoc(collection(db('pendente'), 'chat_global'), {
    uid: 'pendente', texto: 'Não deve publicar'
  }));
  await assertFails(setDoc(doc(db('pendente'), 'backups/pendente'), { dados: 'bloqueado' }));
  await assertFails(setDoc(doc(db('pendente'), 'estatisticas/pendente'), { total: 1 }));
  await assertSucceeds(setDoc(doc(db('pendente'), 'links_perfil/pendente'), {
    uid: 'pendente', link: 'https://example.com'
  }));
  await assertSucceeds(getDoc(doc(db('pendente'), 'links_perfil/pendente')));
  await assertFails(getDoc(doc(db('alice'), 'links_perfil/pendente')));
  await assertFails(getDoc(doc(db('expirado'), 'perfis_publicos/alice')));
});

test('usuário lê apenas o próprio documento privado', async () => {
  await assertSucceeds(getDoc(doc(db('alice'), 'usuarios/alice')));
  await assertFails(getDoc(doc(db('alice'), 'usuarios/bob')));
  await assertFails(getDocs(collection(db('alice'), 'usuarios')));
});

test('perfil público é legível por usuário autenticado, mas só o dono o altera', async () => {
  await assertSucceeds(getDoc(doc(db('bob'), 'perfis_publicos/alice')));
  await assertFails(updateDoc(doc(db('bob'), 'perfis_publicos/alice'), { nome: 'Alterado' }));
  await assertSucceeds(updateDoc(doc(db('alice'), 'perfis_publicos/alice'), { nome: 'Alice Atualizada' }));
});

test('perfil público não aceita email, status ou link social privado', async () => {
  await assertFails(setDoc(doc(db('alice'), 'perfis_publicos/alice2'), {
    uid: 'alice', nome: 'Alice', email: 'alice@example.test'
  }));
  await assertFails(setDoc(doc(db('alice'), 'perfis_publicos/alice2'), {
    uid: 'alice', nome: 'Alice', link: 'https://instagram.com/alice'
  }));
  await assertFails(updateDoc(doc(db('alice'), 'perfis_publicos/alice'), {
    status: 'admin'
  }));
});

test('links sociais só podem ser lidos pelo dono ou por amigo aceito', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'links_perfil/alice'), {
      uid: 'alice', link: 'https://instagram.com/alice'
    });
    await setDoc(doc(ctx.firestore(), 'solicitacoes/alice_bob'), {
      de: 'alice', para: 'bob', status: 'aceito'
    });
  });
  await assertSucceeds(getDoc(doc(db('alice'), 'links_perfil/alice')));
  await assertSucceeds(getDoc(doc(db('bob'), 'links_perfil/alice')));
  await assertFails(getDoc(doc(db('carol'), 'links_perfil/alice')));
  await assertFails(getDocs(collection(db('bob'), 'links_perfil')));
  await assertFails(setDoc(doc(db('bob'), 'links_perfil/alice'), {
    uid: 'alice', link: 'https://attacker.example'
  }));
  await assertFails(setDoc(doc(db('bob'), 'links_perfil/bob'), {
    uid: 'bob', link: 'javascript:alert(1)'
  }));
});

test('backup é privado e isolado por UID', async () => {
  await assertSucceeds(getDoc(doc(db('alice'), 'backups/alice')));
  await assertFails(getDoc(doc(db('bob'), 'backups/alice')));
  await assertSucceeds(setDoc(doc(db('bob'), 'backups/bob'), { uid: 'bob', musicas: '[]' }));
});

test('links públicos permitem leitura sem login, mas não escrita anônima', async () => {
  await assertSucceeds(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'setlists_publicos/demo')));
  await assertFails(setDoc(doc(testEnv.unauthenticatedContext().firestore(), 'setlists_publicos/novo'), { nome: 'Inválido' }));
  await assertSucceeds(setDoc(doc(db('alice'), 'setlists_publicos/novo'), { ownerUid: 'alice', nome: 'Novo' }));
});

test('dono pode apagar compartilhamento público, mas terceiro não', async () => {
  await assertFails(deleteDoc(doc(db('bob'), 'setlists_publicos/demo')));
  await assertSucceeds(deleteDoc(doc(db('alice'), 'setlists_publicos/demo')));
});

test('chat global exige UID autenticado e impede exclusão de mensagem alheia', async () => {
  await assertFails(addDoc(collection(db('bob'), 'chat_global'), { uid: 'alice', texto: 'falsificação' }));
  await assertFails(deleteDoc(doc(db('bob'), 'chat_global/msg-alice')));
  await assertSucceeds(deleteDoc(doc(db('alice'), 'chat_global/msg-alice')));
});

test('solicitações só podem ser criadas pelo remetente autenticado', async () => {
  await assertSucceeds(setDoc(doc(db('alice'), 'solicitacoes/alice_bob'), {
    de: 'alice', para: 'bob', status: 'pendente'
  }));
  await assertFails(setDoc(doc(db('bob'), 'solicitacoes/bob_alice'), {
    de: 'alice', para: 'alice', status: 'pendente'
  }));
});

test('notificações só podem ser lidas pelo destinatário', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'notificacoes/bob_1'), { para: 'bob', deUid: 'alice', lida: false });
  });
  await assertFails(getDoc(doc(db('alice'), 'notificacoes/bob_1')));
  await assertSucceeds(getDoc(doc(db('bob'), 'notificacoes/bob_1')));
});

test('usuário só envia convite de sala a amigo aceito; notificações administrativas são protegidas', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'solicitacoes/alice_bob'), {
      de: 'alice', para: 'bob', status: 'aceito'
    });
  });
  await assertSucceeds(setDoc(doc(db('alice'), 'notificacoes/bob_convite'), {
    para: 'bob', deUid: 'alice', tipo: 'convite_sala', codigo: '1234', lida: false
  }));
  await assertFails(setDoc(doc(db('alice'), 'notificacoes/bob_fake_admin'), {
    para: 'bob', deUid: 'alice', tipo: 'admin_msg', titulo: 'Sou admin', lida: false
  }));
});

test('salas permitem ao host atualizar estado e ao participante apenas a própria presença', async () => {
  await assertSucceeds(updateDoc(doc(db('alice'), 'salas/12345678'), { estado: '{"song":"x"}' }));
  // A reconexão do host regrava o documento e zera viewers/contador.
  await assertSucceeds(updateDoc(doc(db('alice'), 'salas/12345678'), {
    hostNome: 'Alice', viewers: {}, onlineCount: 1, ativa: true
  }));
  await assertFails(updateDoc(doc(db('alice'), 'salas/12345678'), { hostUid: 'bob' }));
  await assertSucceeds(updateDoc(doc(db('bob'), 'salas/12345678'), {
    viewers: { bob: 'Bob' }, onlineCount: 2
  }));
  await assertFails(updateDoc(doc(db('bob'), 'salas/12345678'), {
    viewers: { alice: 'Intruso' }, onlineCount: 2
  }));
});


test('cadastro só pode criar perfil próprio pendente e não pode se ativar', async () => {
  await assertSucceeds(setDoc(doc(db('carol'), 'usuarios/carol'), {
    uid: 'carol', status: 'pendente', nome: 'Carol'
  }));
  await assertFails(updateDoc(doc(db('carol'), 'usuarios/carol'), { status: 'ativo' }));
  await assertFails(setDoc(doc(db('dave'), 'usuarios/dave'), {
    uid: 'dave', status: 'ativo', nome: 'Dave'
  }));
  await assertFails(setDoc(doc(db('frank'), 'usuarios/frank'), {
    uid: 'frank', nome: 'Frank'
  }));
  await assertFails(setDoc(doc(db('eve'), 'usuarios/eve'), {
    uid: 'eve', admin: true, status: 'pendente'
  }));
});

test('administrador pode restaurar conta expirada removendo a validade antiga', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'usuarios/expirada'), {
      uid: 'expirada', status: 'ativo', acessoExpiraEm: 1
    });
    await setDoc(doc(ctx.firestore(), 'perfis_publicos/expirada'), {
      uid: 'expirada', nome: 'Conta restaurada'
    });
  });
  const adminDb = db('moderador', { admin: true });
  await assertSucceeds(updateDoc(doc(adminDb, 'usuarios/expirada'), {
    status: 'ativo', statusEm: Date.now(), acessoExpiraEm: null
  }));
  await assertSucceeds(getDoc(doc(adminDb, 'perfis_publicos/expirada')));
});

test('custom claim administrativa autoriza operações administrativas', async () => {
  const adminDb = db('moderador', { admin: true });
  await assertSucceeds(updateDoc(doc(adminDb, 'usuarios/bob'), { status: 'bloqueado' }));
  await assertSucceeds(getDoc(doc(adminDb, 'perfis_publicos/alice')));
});

test('presença só pode ser gravada pelo UID dono', async () => {
  await assertSucceeds(setDoc(doc(db('alice'), 'presenca/alice'), {
    uid: 'alice', nome: 'Alice', online: true, onlineEm: Date.now()
  }));
  await assertFails(setDoc(doc(db('bob'), 'presenca/alice'), {
    uid: 'alice', nome: 'Falsificador', online: true, onlineEm: Date.now()
  }));
  await assertFails(setDoc(doc(db('bob'), 'presenca/bob'), {
    uid: 'alice', nome: 'Falsificador', online: true, onlineEm: Date.now()
  }));
});

test('criação de sala exige host autenticado e contador inicial coerente', async () => {
  await assertSucceeds(setDoc(doc(db('alice'), 'salas/87654321'), {
    codigo: '87654321', hostUid: 'alice', hostNome: 'Alice',
    ativa: true, onlineCount: 1, estado: '{}'
  }));
  await assertFails(setDoc(doc(db('bob'), 'salas/87654322'), {
    codigo: '87654322', hostUid: 'alice', ativa: true, onlineCount: 1, estado: '{}'
  }));
  await assertFails(setDoc(doc(db('alice'), 'salas/87654323'), {
    codigo: '87654323', hostUid: 'alice', ativa: true, onlineCount: 50, estado: '{}'
  }));
  await assertFails(setDoc(doc(db('alice'), 'salas/1235'), {
    codigo: '1235', hostUid: 'alice', ativa: true, onlineCount: 1, estado: '{}'
  }));
});

test('códigos antigos de quatro dígitos não permitem novas entradas', async () => {
  await assertFails(getDoc(doc(db('carol'), 'salas/1234')));
  await assertFails(updateDoc(doc(db('carol'), 'salas/1234'), {
    viewers: { carol: 'Carol' }, onlineCount: 2
  }));
  await assertSucceeds(getDoc(doc(db('alice'), 'salas/1234')));
  await assertSucceeds(updateDoc(doc(db('alice'), 'salas/1234'), { ativa: false }));
  await assertSucceeds(getDoc(doc(db('bob'), 'salas/5678')));
  await assertSucceeds(updateDoc(doc(db('bob'), 'salas/5678'), {
    viewers: { bob: 'Bob atualizado' }, onlineCount: 2
  }));
});

test('histórico de mensagens da sala não é visível a usuários externos', async () => {
  await assertFails(getDocs(collection(db('bob'), 'salas/12345678/mensagens')));
  await updateDoc(doc(db('bob'), 'salas/12345678'), {
    viewers: { bob: 'Bob' }, onlineCount: 2
  });
  await assertSucceeds(getDocs(collection(db('bob'), 'salas/12345678/mensagens')));
});

test('mensagem de sala exige participação e UID próprio', async () => {
  await updateDoc(doc(db('bob'), 'salas/12345678'), {
    viewers: { bob: 'Bob' }, onlineCount: 2
  });
  await assertSucceeds(addDoc(collection(db('bob'), 'salas/12345678/mensagens'), {
    uid: 'bob', tipo: 'leave', nome: 'Bob', _t: Date.now()
  }));
  await assertFails(addDoc(collection(db('carol'), 'salas/12345678/mensagens'), {
    uid: 'bob', tipo: 'leave', nome: 'Bob', _t: Date.now()
  }));
  await assertFails(addDoc(collection(db('bob'), 'salas/12345678/mensagens'), {
    uid: 'bob', tipo: 'admin', texto: 'Evento forjado'
  }));
});

test('consultas de shows e letras exigem ownerUid', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'shows_voc/alice_show1'), { ownerUid: 'alice' });
    await setDoc(doc(ctx.firestore(), 'shows_voc/bob_show1'), { ownerUid: 'bob' });
  });
  const q = query(collection(db('alice'), 'shows_voc'), where('ownerUid', '==', 'alice'));
  const result = await assertSucceeds(getDocs(q));
  if (result.size !== 1) throw new Error('Consulta retornou documentos fora do proprietário');
});
