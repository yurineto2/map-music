/**
 * Integração REST real contra os emuladores Auth + Firestore.
 * Confirma que currentDocument.exists=false impede dois anfitriões
 * de reivindicarem o mesmo código de sala.
 */
'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const PROJECT_ID = 'demo-map-music-rules';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const FIRESTORE_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const API_KEY = 'fake-api-key';
const COMMIT_URL = `http://${FIRESTORE_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents:commit`;

async function criarUsuario(email) {
  const response = await fetch(
    `http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'SenhaFicticia123!',
        returnSecureToken: true
      })
    }
  );
  const body = await response.json();
  assert.equal(response.ok, true, `Auth emulator: ${JSON.stringify(body)}`);
  assert.ok(body.idToken, 'Auth emulator deve retornar ID token');
  return { uid: body.localId, token: body.idToken };
}

function salaName(code) {
  return `projects/${PROJECT_ID}/databases/(default)/documents/salas/${code}`;
}

function salaFields(code, hostUid) {
  return {
    codigo: { stringValue: code },
    hostUid: { stringValue: hostUid },
    hostNome: { stringValue: hostUid },
    estado: { stringValue: '{}' },
    ativa: { booleanValue: true },
    onlineCount: { integerValue: '1' }
  };
}

async function criarSala(code, user) {
  return fetch(COMMIT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${user.token}`
    },
    body: JSON.stringify({
      writes: [{
        update: { name: salaName(code), fields: salaFields(code, user.uid) },
        updateTransforms: [{
          fieldPath: 'hostUltimoSinal',
          setToServerValue: 'REQUEST_TIME'
        }],
        currentDocument: { exists: false }
      }]
    })
  });
}

async function lerSala(code, user) {
  return fetch(`http://${FIRESTORE_HOST}/v1/${salaName(code)}`, {
    headers: { Authorization: `Bearer ${user.token}` }
  });
}

test('REST: precondição create-only impede takeover concorrente de sala', async () => {
  const hostA = await criarUsuario(`host-a-${Date.now()}@example.test`);
  const hostB = await criarUsuario(`host-b-${Date.now()}@example.test`);
  const code = '8642';

  // Dispara as duas criações ao mesmo tempo: a precondição deve eleger
  // exatamente um proprietário, sem permitir que o outro sobrescreva a sala.
  const [responseA, responseB] = await Promise.all([
    criarSala(code, hostA),
    criarSala(code, hostB)
  ]);
  const responses = [responseA, responseB];
  assert.equal(responses.filter(response => response.status === 200).length, 1,
    'Exatamente um anfitrião deve criar a sala');
  const rejected = responses.find(response => response.status !== 200);
  assert.ok(rejected, 'A segunda criação deve ser rejeitada pela precondição create-only');
  const rejectedBody = await rejected.json();
  assert.ok(
    rejected.status === 409 ||
    (rejected.status === 400 && ['FAILED_PRECONDITION', 'ALREADY_EXISTS'].includes(
      String(rejectedBody.error && rejectedBody.error.status || '').toUpperCase()
    )),
    'A segunda criação deve falhar por conflito/precondição, não por permissão: ' + JSON.stringify(rejectedBody)
  );

  const owner = responseA.status === 200 ? hostA : hostB;
  const nonOwner = responseA.status === 200 ? hostB : hostA;

  const read = await lerSala(code, owner);
  assert.equal(read.status, 200, 'O anfitrião vencedor deve continuar lendo a própria sala');
  const stored = await read.json();
  assert.equal(stored.fields.hostUid.stringValue, owner.uid, 'A sala deve pertencer ao único anfitrião vencedor');

  const takeover = await fetch(`http://${FIRESTORE_HOST}/v1/${salaName(code)}?updateMask.fieldPaths=hostUid`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${nonOwner.token}`
    },
    body: JSON.stringify({ fields: { hostUid: { stringValue: nonOwner.uid } } })
  });
  assert.equal(takeover.status, 403, 'As regras devem impedir que o anfitrião perdedor altere a sala');
});
