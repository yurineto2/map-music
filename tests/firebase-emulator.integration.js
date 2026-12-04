'use strict';

const assert = require('node:assert/strict');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const PROJECT_ID = 'map-music-eb8aa';
const API_KEY = 'fake-api-key';
const AUTH_BASE = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const DOC_BASE = 'http://127.0.0.1:8085/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';

function fields(values) {
  const out = {};
  for (const [key, value] of Object.entries(values)) {
    out[key] = typeof value === 'boolean' ? { booleanValue: value }
      : typeof value === 'number' ? { integerValue: String(value) }
      : { stringValue: String(value) };
  }
  return { fields: out };
}

async function authRequest(method, body) {
  const response = await fetch(AUTH_BASE + '/accounts:' + method + '?key=' + API_KEY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new Error('Auth Emulator: ' + JSON.stringify(data));
  return data;
}

async function firestoreRequest(path, token, method, body) {
  const response = await fetch(DOC_BASE + path, {
    method: method || 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { status: response.status, data: await response.json().catch(() => ({})) };
}

async function run() {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('Este teste só pode rodar dentro de firebase emulators:exec (Auth + Firestore).');
  }

  const app = initializeApp({ projectId: PROJECT_ID });
  const auth = getAuth(app);
  const db = getFirestore(app);
  try {
    const email = 'security-smoke-' + Date.now() + '@example.test';
    const password = 'Local-Test-Only-2026!';
    let session = await authRequest('signUp', {
      email, password, returnSecureToken: true
    });
    const uid = session.localId;
    assert.ok(uid, 'Auth Emulator deve criar UID de teste');

    let result = await firestoreRequest('/usuarios?documentId=' + encodeURIComponent(uid),
      session.idToken, 'POST', fields({ uid, status: 'pendente' }));
    assert.equal(result.status, 200, 'cadastro próprio pendente deve ser permitido');

    result = await firestoreRequest('/usuarios/' + encodeURIComponent(uid) + '?updateMask.fieldPaths=status',
      session.idToken, 'PATCH', fields({ status: 'ativo' }));
    assert.equal(result.status, 403, 'usuário não pode ativar a própria conta');

    result = await firestoreRequest('/chat_global?documentId=pending-message',
      session.idToken, 'POST', fields({ uid, texto: 'não deve entrar' }));
    assert.equal(result.status, 403, 'conta pendente não pode publicar no chat');

    await db.collection('usuarios').doc(uid).set({
      uid, status: 'ativo', atualizadoEm: Date.now()
    }, { merge: true });

    result = await firestoreRequest('/chat_global?documentId=active-message',
      session.idToken, 'POST', fields({ uid, texto: 'teste local autorizado' }));
    assert.equal(result.status, 200, 'conta ativa pode publicar no chat');

    result = await firestoreRequest('/usuarios?pageSize=1', session.idToken, 'GET');
    assert.equal(result.status, 403, 'usuário comum não pode listar todos os usuários');

    await auth.setCustomUserClaims(uid, { admin: true });
    session = await authRequest('signInWithPassword', {
      email, password, returnSecureToken: true
    });
    result = await firestoreRequest('/usuarios?pageSize=1', session.idToken, 'GET');
    assert.equal(result.status, 200, 'custom claim admin deve permitir listar usuários');

    console.log('Integração Auth + Firestore Emulator aprovada: cadastro pendente, bloqueio de autoativação, acesso por status ativo e custom claim administrativa.');
  } finally {
    await app.delete();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
