'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const projectId = process.env.GCLOUD_PROJECT || 'demo-map-music-rules';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const functionsHost = process.env.FUNCTIONS_EMULATOR_HOST || '127.0.0.1:5001';
const region = 'southamerica-east1';

async function signIn(email, password) {
  const response = await fetch(
    'http://' + authHost + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    }
  );
  const body = await response.json();
  assert.equal(response.ok, true, 'Auth Emulator sign-in should succeed: ' + JSON.stringify(body));
  return body;
}

async function invoke(name, idToken, data = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (idToken) headers.Authorization = 'Bearer ' + idToken;
  const response = await fetch(
    'http://' + functionsHost + '/' + projectId + '/' + region + '/' + name,
    { method: 'POST', headers, body: JSON.stringify({ data }) }
  );
  return { response, body: await response.json() };
}

test('callable protocol: rejects unauthenticated and non-admin deletion requests', async () => {
  const app = initializeApp({ projectId }, 'callable-authz-' + randomUUID());
  const auth = getAuth(app);
  const email = 'ordinary-' + randomUUID() + '@example.test';
  const password = 'test-password-123';
  let uid;

  try {
    const user = await auth.createUser({ email, password });
    uid = user.uid;
    const signed = await signIn(email, password);

    const unauthenticated = await invoke('deleteMyAccount', null, {});
    assert.equal(unauthenticated.response.ok, false);
    assert.equal(unauthenticated.body.error.status, 'UNAUTHENTICATED');

    const forbidden = await invoke('adminDeleteAccount', signed.idToken, { targetUid: 'someone-else' });
    assert.equal(forbidden.response.ok, false);
    assert.equal(forbidden.body.error.status, 'PERMISSION_DENIED');
  } finally {
    if (uid) await auth.deleteUser(uid).catch(() => {});
    await deleteApp(app);
  }
});

test('callable protocol: recent-auth self deletion completes through verified callable endpoint', async () => {
  const app = initializeApp({ projectId }, 'callable-self-' + randomUUID());
  const auth = getAuth(app);
  const db = getFirestore(app);
  const uid = 'self-' + randomUUID();
  const email = uid + '@example.test';
  const password = 'test-password-123';

  try {
    await auth.createUser({ uid, email, password });
    await db.collection('usuarios').doc(uid).set({ uid, nome: 'Self deletion test' });
    const signed = await signIn(email, password);
    let result = null;

    for (let i = 0; i < 100; i++) {
      const call = await invoke('deleteMyAccount', signed.idToken, {});
      assert.equal(call.response.ok, true, 'callable self deletion should succeed: ' + JSON.stringify(call.body));
      result = call.body.result;
      if (result && result.complete === true) break;
    }

    assert.equal(result && result.complete, true, 'self deletion job should complete');
    assert.equal((await db.collection('usuarios').doc(uid).get()).exists, false);
    await assert.rejects(() => auth.getUser(uid), error => error.code === 'auth/user-not-found');
  } finally {
    await db.collection('usuarios').doc(uid).delete().catch(() => {});
    await auth.deleteUser(uid).catch(() => {});
    await deleteApp(app);
  }
});

test('callable protocol: verified admin claim can delete another account', async () => {
  const app = initializeApp({ projectId }, 'callable-admin-' + randomUUID());
  const auth = getAuth(app);
  const db = getFirestore(app);
  const adminUid = 'admin-' + randomUUID();
  const targetUid = 'target-' + randomUUID();
  const adminEmail = adminUid + '@example.test';
  const targetEmail = targetUid + '@example.test';
  const password = 'test-password-123';

  try {
    await auth.createUser({ uid: adminUid, email: adminEmail, password });
    const staleAdminSession = await signIn(adminEmail, password);
    await auth.setCustomUserClaims(adminUid, { admin: true });
    await auth.createUser({ uid: targetUid, email: targetEmail, password });
    await db.collection('usuarios').doc(targetUid).set({ uid: targetUid, nome: 'Admin target' });

    const staleSelfDelete = await invoke('deleteMyAccount', staleAdminSession.idToken, {});
    assert.equal(staleSelfDelete.response.ok, false);
    assert.equal(staleSelfDelete.body.error.status, 'PERMISSION_DENIED');
    assert.equal((await auth.getUser(adminUid)).uid, adminUid, 'admin self-deletion with stale token must be rejected');

    const signedAdmin = await signIn(adminEmail, password);

    let result = null;

    for (let i = 0; i < 100; i++) {
      const call = await invoke('adminDeleteAccount', signedAdmin.idToken, { targetUid });
      assert.equal(call.response.ok, true, 'admin deletion should succeed: ' + JSON.stringify(call.body));
      result = call.body.result;
      if (result && result.complete === true) break;
    }

    assert.equal(result && result.complete, true, 'admin deletion job should complete');
    assert.equal((await db.collection('usuarios').doc(targetUid).get()).exists, false);
    await assert.rejects(() => auth.getUser(targetUid), error => error.code === 'auth/user-not-found');
    assert.equal((await auth.getUser(adminUid)).uid, adminUid, 'admin account must remain');
  } finally {
    await db.collection('usuarios').doc(targetUid).delete().catch(() => {});
    await auth.deleteUser(targetUid).catch(() => {});
    await auth.deleteUser(adminUid).catch(() => {});
    await deleteApp(app);
  }
});
