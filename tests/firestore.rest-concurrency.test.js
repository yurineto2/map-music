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
const CREATE_ONLY_QUERY = '?updateMask.fieldPaths=codigo&updateMask.fieldPaths=hostUid&updateMask.fieldPaths=hostNome&updateMask.fieldPaths=estado&updateMask.fieldPaths=ativa&updateMask.fieldPaths=onlineCount&currentDocument.exists=false';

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

function salaUrl(code, query) {
  return `http://${FIRESTORE_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/salas/${code}${query || ''}`;
}

function salaBody(code, hostUid) {
  return {
    fields: {
      codigo: { stringValue: code },
      hostUid: { stringValue: hostUid },
      hostNome: { stringValue: hostUid },
      estado: { stringValue: '{}' },
      ativa: { booleanValue: true },
      onlineCount: { integerValue: '1' }
    }
  };
}

async function criarPerfilAtivo(user) {
  const url = 'http://' + FIRESTORE_HOST
    + '/v1/projects/' + PROJECT_ID
    + '/databases/(default)/documents/usuarios/' + user.uid
    + '?updateMask.fieldPaths=uid&updateMask.fieldPaths=status';
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer owner'
    },
    body: JSON.stringify({
      fields: {
        uid: { stringValue: user.uid },
        status: { stringValue: 'ativo' }
      }
    })
  });
  assert.equal(response.ok, true, 'Firestore emulator seed: ' + response.status + ' ' + await response.text());
}

async function patchSala(code, user, query) {
  return fetch(salaUrl(code, query), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${user.token}`
    },
    body: JSON.stringify(salaBody(code, user.uid))
  });
}

test('REST: precondição create-only impede takeover concorrente de sala', async () => {
  const hostA = await criarUsuario(`host-a-${Date.now()}@example.test`);
  const hostB = await criarUsuario(`host-b-${Date.now()}@example.test`);
  // A conta precisa existir e estar ativa no Firestore antes de criar sala.
  await Promise.all([criarPerfilAtivo(hostA), criarPerfilAtivo(hostB)]);
  const code = '8642';

  // Dispara as duas criações ao mesmo tempo: a precondição deve eleger
  // exatamente um proprietário, sem permitir que o outro sobrescreva a sala.
  const [responseA, responseB] = await Promise.all([
    patchSala(code, hostA, CREATE_ONLY_QUERY),
    patchSala(code, hostB, CREATE_ONLY_QUERY)
  ]);
  const statuses = [responseA.status, responseB.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 409], 'Exatamente um anfitrião deve criar a sala; o outro deve receber conflito');

  const owner = responseA.status === 200 ? hostA : hostB;
  const nonOwner = responseA.status === 200 ? hostB : hostA;

  const read = await fetch(salaUrl(code), {
    headers: { Authorization: `Bearer ${owner.token}` }
  });
  assert.equal(read.status, 200, 'O anfitrião vencedor deve continuar lendo a própria sala');
  const stored = await read.json();
  assert.equal(stored.fields.hostUid.stringValue, owner.uid, 'A sala deve pertencer ao único anfitrião vencedor');

  const takeover = await fetch(salaUrl(code, '?updateMask.fieldPaths=hostUid'), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${nonOwner.token}`
    },
    body: JSON.stringify({ fields: { hostUid: { stringValue: nonOwner.uid } } })
  });
  assert.equal(takeover.status, 403, 'As regras devem impedir que o anfitrião perdedor altere a sala');
});
