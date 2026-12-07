'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { main } = require('../scripts/process-account-deletion');

const projectId = process.env.GCLOUD_PROJECT || 'demo-map-music-rules';

test('Spark CLI preview is read-only and explicit apply deletes only emulator test account', async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'Firestore Emulator must be running');
  assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST, 'Auth Emulator must be running');

  const suffix = randomUUID();
  const uid = 'spark-cli-' + suffix;
  const app = initializeApp({ projectId }, 'spark-cli-test-' + suffix);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const output = [];
  const dependencies = {
    initializeApp: options => initializeApp({ projectId: options.projectId }, 'spark-cli-runtime-' + suffix),
    applicationDefault: () => undefined,
    getAuth,
    getFirestore,
    stdout: value => output.push(value)
  };

  try {
    await auth.createUser({ uid, email: uid + '@example.test', password: 'test-password-123' });
    await db.collection('usuarios').doc(uid).set({ uid, nome: 'CLI test' });

    await main(['node', 'script', '--uid', uid, '--project', projectId], dependencies);
    assert.match(output.join(''), /PRÉVIA SOMENTE LEITURA/);
    assert.equal((await db.collection('usuarios').doc(uid).get()).exists, true);
    assert.equal((await auth.getUser(uid)).uid, uid);
    assert.equal((await db.collection('__accountDeletionJobs').doc('manual_' + uid).get()).exists, false);

    output.length = 0;
    await main([
      'node', 'script', '--uid', uid, '--project', projectId,
      '--apply', '--confirm-uid', uid, '--backup-confirmed'
    ], dependencies);

    assert.match(output.join(''), /Exclusão concluída/);
    assert.equal((await db.collection('usuarios').doc(uid).get()).exists, false);
    await assert.rejects(() => auth.getUser(uid), error => error.code === 'auth/user-not-found');
    const job = await db.collection('__accountDeletionJobs').doc('manual_' + uid).get();
    assert.equal(job.exists, true);
    assert.equal(job.data().status, 'complete');
  } finally {
    await db.recursiveDelete(db.collection('__accountDeletionJobs').doc('manual_' + uid)).catch(() => {});
    await db.collection('usuarios').doc(uid).delete().catch(() => {});
    await auth.deleteUser(uid).catch(() => {});
    const runtime = require('firebase-admin/app').getApps().find(x => x.name === 'spark-cli-runtime-' + suffix);
    if (runtime) await deleteApp(runtime);
    await deleteApp(app);
  }
});
