'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { processDeletion, STAGES } = require('./deletion-service');

const projectId = process.env.GCLOUD_PROJECT || 'demo-map-music-rules';

test('integration: removes account data and owned rooms, preserving other hosts rooms and legacy lyrics', async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'Firestore Emulator must be running');
  assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST, 'Auth Emulator must be running');

  const app = initializeApp({ projectId }, 'account-deletion-integration');
  const db = getFirestore(app);
  const auth = getAuth(app);
  const uid = 'target-' + Date.now();
  const otherHostUid = 'host-' + Date.now();
  const ownRoomId = 'own-' + Date.now();
  const otherRoomId = 'other-' + Date.now();
  const jobRef = db.collection('__accountDeletionJobs').doc('integration-' + uid);

  try {
    await auth.createUser({ uid, email: uid + '@example.test', password: 'test-password-123' });
    await auth.createUser({ uid: otherHostUid, email: otherHostUid + '@example.test', password: 'test-password-123' });

    await db.collection('usuarios').doc(uid).set({ uid, nome: 'Target' });
    await db.collection('backups').doc(uid).set({ uid, payload: 'backup' });
    await db.collection('estatisticas').doc(uid).set({ uid, total: 1 });
    await db.collection('presenca').doc(uid).set({ uid, online: true });
    await db.collection('perfis_publicos').doc(uid).set({ uid, nome: 'Target' });
    await db.collection('perfis_links').doc(uid).set({ uid });
    await db.collection('solicitacoes').doc('out-' + uid).set({ de: uid, para: otherHostUid });
    await db.collection('solicitacoes').doc('in-' + uid).set({ de: otherHostUid, para: uid });
    await db.collection('notificacoes').doc('to-' + uid).set({ para: uid, de: otherHostUid });
    await db.collection('notificacoes').doc('from-' + uid).set({ para: otherHostUid, de: uid });
    await db.collection('chat_global').doc('chat-' + uid).set({ uid, texto: 'test' });
    await db.collection('setlists_publicos').doc('set-' + uid).set({ uid });
    await db.collection('musicas_publicas').doc('song-' + uid).set({ uid });
    await db.collection('shows_voc').doc('show-' + uid).set({ ownerUid: uid });
    await db.collection('letras_voc').doc('lyric-' + uid).set({ ownerUid: uid, letra: 'owned' });
    await db.collection('letras_voc').doc('legacy-ambiguous-' + uid).set({ letra: 'preserve' });

    await db.collection('salas').doc(ownRoomId).set({ hostUid: uid, estado: 'ativa' });
    await db.collection('salas').doc(ownRoomId).collection('participantes').doc(uid).set({ uid });
    await db.collection('salas').doc(ownRoomId).collection('participantes').doc('guest').set({ uid: 'guest' });

    await db.collection('salas').doc(otherRoomId).set({ hostUid: otherHostUid, estado: 'ativa' });
    await db.collection('salas').doc(otherRoomId).collection('participantes').doc(uid).set({ uid });
    await db.collection('salas').doc(otherRoomId).collection('participantes').doc(otherHostUid).set({ uid: otherHostUid });

    let result = { complete: false };
    for (let i = 0; i < STAGES.length * 5 && !result.complete; i++) {
      result = await processDeletion({ db, auth, uid, actorUid: uid, jobRef });
    }
    assert.equal(result.complete, true, 'deletion job should complete');

    const remainingOwnedRoom = await db.collection('salas').doc(ownRoomId).get();
    const remainingOtherRoom = await db.collection('salas').doc(otherRoomId).get();
    assert.equal(remainingOwnedRoom.exists, false, 'host room must be removed');
    assert.equal(remainingOtherRoom.exists, true, 'other host room must be preserved');

    const removedMembership = await db.collection('salas').doc(otherRoomId).collection('participantes').doc(uid).get();
    const preservedMembership = await db.collection('salas').doc(otherRoomId).collection('participantes').doc(otherHostUid).get();
    assert.equal(removedMembership.exists, false, 'deleted account membership must be removed');
    assert.equal(preservedMembership.exists, true, 'other participant must be preserved');

    for (const [collection, id] of [
      ['usuarios', uid], ['backups', uid], ['estatisticas', uid], ['presenca', uid],
      ['perfis_publicos', uid], ['perfis_links', uid], ['solicitacoes', 'out-' + uid],
      ['solicitacoes', 'in-' + uid], ['notificacoes', 'to-' + uid], ['notificacoes', 'from-' + uid],
      ['chat_global', 'chat-' + uid], ['setlists_publicos', 'set-' + uid],
      ['musicas_publicas', 'song-' + uid], ['shows_voc', 'show-' + uid],
      ['letras_voc', 'lyric-' + uid]
    ]) {
      const doc = await db.collection(collection).doc(id).get();
      assert.equal(doc.exists, false, collection + '/' + id + ' should be deleted');
    }

    const legacy = await db.collection('letras_voc').doc('legacy-ambiguous-' + uid).get();
    assert.equal(legacy.exists, true, 'ambiguous legacy lyric must be preserved');

    await assert.rejects(() => auth.getUser(uid), error => error.code === 'auth/user-not-found');
    assert.ok((await auth.getUser(otherHostUid)).uid === otherHostUid, 'other host Auth account must remain');
  } finally {
    await db.recursiveDelete(jobRef.parent.doc(jobRef.id)).catch(() => {});
    await db.recursiveDelete(db.collection('salas').doc(ownRoomId)).catch(() => {});
    await db.recursiveDelete(db.collection('salas').doc(otherRoomId)).catch(() => {});
    for (const collection of [
      'usuarios', 'backups', 'estatisticas', 'presenca', 'perfis_publicos', 'perfis_links',
      'solicitacoes', 'notificacoes', 'chat_global', 'setlists_publicos', 'musicas_publicas',
      'shows_voc', 'letras_voc'
    ]) {
      const ids = collection === 'solicitacoes'
        ? ['out-' + uid, 'in-' + uid]
        : collection === 'notificacoes'
          ? ['to-' + uid, 'from-' + uid]
          : collection === 'chat_global' ? ['chat-' + uid]
            : collection === 'setlists_publicos' ? ['set-' + uid]
              : collection === 'musicas_publicas' ? ['song-' + uid]
                : collection === 'shows_voc' ? ['show-' + uid]
                  : collection === 'letras_voc' ? ['lyric-' + uid, 'legacy-ambiguous-' + uid]
                    : [uid];
      for (const id of ids) await db.collection(collection).doc(id).delete().catch(() => {});
    }
    await auth.deleteUser(uid).catch(() => {});
    await auth.deleteUser(otherHostUid).catch(() => {});
    await deleteApp(app);
  }
});
