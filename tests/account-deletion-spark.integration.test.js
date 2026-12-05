'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { STAGES, processDeletion } = require('../functions/deletion-service');

const emulatorReady = Boolean(
  process.env.FIRESTORE_EMULATOR_HOST &&
  process.env.FIREBASE_AUTH_EMULATOR_HOST
);

test('Spark deletion service removes only synthetic account data and resumes from its job', {
  skip: !emulatorReady && 'Requires Firestore and Auth emulators; run npm run emulators:exec'
}, async () => {
  const projectId = 'demo-map-music-rules';
  const app = initializeApp({ projectId }, 'account-deletion-integration-' + Date.now());
  const auth = getAuth(app);
  const db = getFirestore(app);
  const uid = 'synthetic-' + Date.now();
  const otherHostUid = 'synthetic-host-' + Date.now();
  const jobRef = db.collection('__accountDeletionJobs').doc('manual_' + uid);

  try {
    await auth.createUser({ uid, email: uid + '@example.invalid' });
    await auth.createUser({ uid: otherHostUid, email: otherHostUid + '@example.invalid' });

    // Synthetic documents covering collection queries and UID-keyed documents.
    const collectionDocs = [
      ['solicitacoes', 'outgoing', { de: uid }],
      ['solicitacoes', 'incoming', { para: uid }],
      ['notificacoes', 'recipient', { para: uid }],
      ['notificacoes', 'sender', { de: uid }],
      ['chat_global', 'message', { uid }],
      ['setlists_publicos', 'setlist', { uid }],
      ['musicas_publicas', 'song', { uid }],
      ['shows_voc', 'show', { ownerUid: uid }],
      ['letras_voc', 'lyric', { ownerUid: uid }]
    ];
    for (const [collection, id, data] of collectionDocs) {
      await db.collection(collection).doc(id + '_' + uid).set(data);
    }

    const keyedCollections = [
      'perfis_publicos', 'perfis_links', 'presenca',
      'estatisticas', 'backups', 'usuarios'
    ];
    for (const collection of keyedCollections) {
      await db.collection(collection).doc(uid).set({ uid, synthetic: true });
    }

    const ownedRoom = db.collection('salas').doc('owned_' + uid);
    await ownedRoom.set({ hostUid: uid });
    await ownedRoom.collection('participantes').doc('nested').set({ uid, synthetic: true });

    const foreignRoom = db.collection('salas').doc('not_owned_' + uid);
    await foreignRoom.set({ hostUid: otherHostUid });
    const foreignImmediatelyAfterSet = await foreignRoom.get();
    assert.equal(
      foreignImmediatelyAfterSet.exists,
      true,
      'foreign room must be readable immediately after its own set()'
    );
    assert.equal(
      foreignImmediatelyAfterSet.get('hostUid'),
      otherHostUid,
      'foreign room host must match the foreign Auth UID immediately after set()'
    );

    const targetMembership = foreignRoom.collection('participantes').doc(uid);
    await targetMembership.set({ uid, synthetic: true });
    await targetMembership.collection('metadata').doc('private').set({ ownerUid: uid, synthetic: true });
    const otherMembership = foreignRoom.collection('participantes').doc(otherHostUid);
    await otherMembership.set({ uid: otherHostUid, synthetic: true });
    await otherMembership.collection('metadata').doc('preserve').set({ ownerUid: otherHostUid, synthetic: true });
    // A collection-group query named "participantes" can also match other parents.
    // This unrelated membership must survive the room-only cleanup stage.
    const unrelatedMembership = db.collection('grupos').doc('group_' + uid)
      .collection('participantes').doc(uid);
    await unrelatedMembership.set({ uid, synthetic: true });

    // Verify fixture again after all nested writes and before invoking deletion logic.
    const foreignBefore = await foreignRoom.get();
    assert.equal(foreignBefore.exists, true, 'foreign room must exist before deletion starts');
    assert.notEqual(foreignBefore.get('hostUid'), uid, 'foreign room host must differ from target UID');
    const ownedRoomsBefore = await db.collection('salas').where('hostUid', '==', uid).get();
    assert.deepEqual(
      ownedRoomsBefore.docs.map(doc => doc.id),
      [ownedRoom.id],
      'ownedRooms query must select only the target host room'
    );

    // First call processes one stage. The next call simulates a fresh process
    // resuming from the persisted job document.
    const first = await processDeletion({ db, auth, uid, jobRef, actorUid: 'emulator-test' });
    assert.equal(first.complete, false);
    assert.equal(first.stage, STAGES[0]);

    assert.equal((await foreignRoom.get()).exists, true, 'foreign room must survive owned-room stage');
    let result = first;
    let guard = 0;
    while (!result.complete && guard++ < 100) {
      result = await processDeletion({ db, auth, uid, jobRef, actorUid: 'emulator-test' });
      assert.equal((await foreignRoom.get()).exists, true, 'foreign room must survive stage ' + (result.stage || 'auth'));
    }
    assert.equal(result.complete, true, 'job should reach complete state');

    await assert.rejects(() => auth.getUser(uid), error => error.code === 'auth/user-not-found');
    for (const [collection, id] of collectionDocs) {
      const snap = await db.collection(collection).doc(id + '_' + uid).get();
      assert.equal(snap.exists, false, collection + '/' + id + ' should be deleted');
    }
    for (const collection of keyedCollections) {
      const snap = await db.collection(collection).doc(uid).get();
      assert.equal(snap.exists, false, collection + '/' + uid + ' should be deleted');
    }

    assert.equal((await ownedRoom.get()).exists, false, 'owned room should be recursively deleted');
    assert.equal((await foreignRoom.get()).exists, true, 'other user room must remain');
    assert.equal(
      (await foreignRoom.collection('participantes').doc(uid).get()).exists,
      false,
      'target membership in another room should be removed'
    );
    assert.equal(
      (await foreignRoom.collection('participantes').doc(otherHostUid).get()).exists,
      true,
      'unrelated participant must be preserved'
    );
    assert.equal(
      (await targetMembership.collection('metadata').doc('private').get()).exists,
      false,
      'deleted participant descendants must also be removed'
    );
    assert.equal(
      (await otherMembership.collection('metadata').doc('preserve').get()).exists,
      true,
      'unrelated participant descendants must be preserved'
    );
    assert.equal(
      (await unrelatedMembership.get()).exists,
      true,
      'same-named participant collections outside salas must be preserved'
    );

    const job = await jobRef.get();
    assert.equal(job.data().status, 'complete');
    assert.ok(job.data().deletedCount >= collectionDocs.length + keyedCollections.length);
  } finally {
    // Remove only the synthetic job/room artifacts if a test assertion fails.
    await db.recursiveDelete(db.collection('__accountDeletionJobs').doc('manual_' + uid)).catch(() => {});
    await db.recursiveDelete(db.collection('salas').doc('owned_' + uid)).catch(() => {});
    await db.recursiveDelete(db.collection('salas').doc('not_owned_' + uid)).catch(() => {});
    await db.recursiveDelete(db.collection('grupos').doc('group_' + uid)).catch(() => {});
    await auth.deleteUser(uid).catch(() => {});
    await auth.deleteUser(otherHostUid).catch(() => {});
    await deleteApp(app);
  }
});
