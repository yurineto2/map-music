'use strict';

const PAGE_SIZE = 300;
const RESERVED_UIDS = new Set(['admin', 'admin_local', 'local']);

const STAGES = [
  'ownedRooms',
  'foreignRoomMemberships',
  'friendRequestsOutgoing',
  'friendRequestsIncoming',
  'notificationsRecipient',
  'notificationsSender',
  'globalChat',
  'publicSetlists',
  'publicSongs',
  'vocalShows',
  'vocalLyrics',
  'publicProfile',
  'profileLinks',
  'presence',
  'statistics',
  'backup',
  'userProfile',
  'auth'
];

function buildStageQuery(db, uid, stage) {
  switch (stage) {
    case 'ownedRooms':
      return db.collection('salas').where('hostUid', '==', uid).limit(PAGE_SIZE);
    case 'foreignRoomMemberships':
      // This is intentionally unbounded: the collection-group query must inspect all
      // matching UIDs before path filtering, or unrelated groups could hide later rooms.
      return db.collectionGroup('participantes').where('uid', '==', uid);
    case 'friendRequestsOutgoing':
      return db.collection('solicitacoes').where('de', '==', uid).limit(PAGE_SIZE);
    case 'friendRequestsIncoming':
      return db.collection('solicitacoes').where('para', '==', uid).limit(PAGE_SIZE);
    case 'notificationsRecipient':
      return db.collection('notificacoes').where('para', '==', uid).limit(PAGE_SIZE);
    case 'notificationsSender':
      return db.collection('notificacoes').where('de', '==', uid).limit(PAGE_SIZE);
    case 'globalChat':
      return db.collection('chat_global').where('uid', '==', uid).limit(PAGE_SIZE);
    case 'publicSetlists':
      return db.collection('setlists_publicos').where('uid', '==', uid).limit(PAGE_SIZE);
    case 'publicSongs':
      return db.collection('musicas_publicas').where('uid', '==', uid).limit(PAGE_SIZE);
    case 'vocalShows':
      return db.collection('shows_voc').where('ownerUid', '==', uid).limit(PAGE_SIZE);
    case 'vocalLyrics':
      return db.collection('letras_voc').where('ownerUid', '==', uid).limit(PAGE_SIZE);
    case 'publicProfile':
      return db.collection('perfis_publicos').doc(uid).get().then(s => ({ docs: s.exists ? [s] : [] }));
    case 'profileLinks':
      return db.collection('perfis_links').doc(uid).get().then(s => ({ docs: s.exists ? [s] : [] }));
    case 'presence':
      return db.collection('presenca').doc(uid).get().then(s => ({ docs: s.exists ? [s] : [] }));
    case 'statistics':
      return db.collection('estatisticas').doc(uid).get().then(s => ({ docs: s.exists ? [s] : [] }));
    case 'backup':
      return db.collection('backups').doc(uid).get().then(s => ({ docs: s.exists ? [s] : [] }));
    case 'userProfile':
      if (RESERVED_UIDS.has(uid)) return Promise.resolve({ docs: [] });
      return db.collection('usuarios').doc(uid).get().then(s => ({ docs: s.exists ? [s] : [] }));
    default:
      return Promise.resolve({ docs: [] });
  }
}

// Walk only descendants of the exact document reference. This avoids relying on
// recursiveDelete's emulator traversal behavior and cannot select sibling rooms.
async function deleteDocumentTree(ref) {
  const subcollections = await ref.listCollections();
  for (const collection of subcollections) {
    while (true) {
      const page = await collection.limit(PAGE_SIZE).get();
      if (page.empty) break;
      for (const child of page.docs) {
        await deleteDocumentTree(child.ref);
      }
    }
  }
  await ref.delete();
}

async function deleteStagePage({ db, uid, stage }) {
  if (stage === 'ownedRooms') {
    const snap = await buildStageQuery(db, uid, stage).get();
    if (!snap.docs.length) return { done: true, deleted: 0 };
    for (const room of snap.docs) {
      // Delete only the selected room and its own nested subcollections.
      await deleteDocumentTree(room.ref);
    }
    return { done: false, deleted: snap.docs.length };
  }

  if (stage === 'foreignRoomMemberships') {
    const snap = await buildStageQuery(db, uid, stage).get();
    const memberships = snap.docs.filter(doc => {
      const parts = String(doc.ref.path || '').split('/');
      return parts.length === 4 && parts[0] === 'salas' && parts[2] === 'participantes';
    });
    if (!memberships.length) return { done: true, deleted: 0 };
    // Collection-group queries are global: enforce the exact room path before deletion.
    // Remove only this account's membership and descendants; preserve the room and peers.
    for (const membership of memberships) {
      await deleteDocumentTree(membership.ref);
    }
    return { done: false, deleted: memberships.length };
  }

  const queryOrSnapshot = await buildStageQuery(db, uid, stage);
  const snapshot = queryOrSnapshot && typeof queryOrSnapshot.get === 'function'
    ? await queryOrSnapshot.get()
    : queryOrSnapshot;
  const docs = snapshot && Array.isArray(snapshot.docs) ? snapshot.docs : [];
  if (!docs.length) return { done: true, deleted: 0 };

  const batch = db.batch();
  for (const doc of docs) batch.delete(doc.ref);
  await batch.commit();
  return { done: false, deleted: docs.length };
}

async function processDeletion({ db, auth, uid, jobRef, actorUid, now = Date.now }) {
  if (RESERVED_UIDS.has(uid)) throw new Error('RESERVED_ACCOUNT');
  const snap = await jobRef.get();
  let job = snap.exists ? snap.data() : null;

  if (!job) {
    job = {
      uid, actorUid, status: 'running', stageIndex: 0,
      stages: STAGES, createdAt: now(), updatedAt: now(), deletedCount: 0
    };
    await jobRef.create(job);
  } else if (job.status === 'complete') {
    return { complete: true, deletedCount: job.deletedCount || 0 };
  } else {
    await jobRef.set({ status: 'running', updatedAt: now() }, { merge: true });
  }

  let stageIndex = Number(job.stageIndex) || 0;
  let deletedCount = Number(job.deletedCount) || 0;

  if (stageIndex < STAGES.length - 1) {
    const stage = STAGES[stageIndex];
    const result = await deleteStagePage({ db, uid, stage });
    deletedCount += result.deleted;
    if (result.done) stageIndex += 1;
    await jobRef.set({
      stageIndex, deletedCount, lastStage: stage,
      updatedAt: now(), status: 'running'
    }, { merge: true });
    return { complete: false, stage, deleted: result.deleted, nextStage: STAGES[stageIndex] || 'auth' };
  }

  // Authentication is deliberately the final irreversible step.
  try {
    await auth.deleteUser(uid);
  } catch (error) {
    if (!error || error.code !== 'auth/user-not-found') throw error;
  }
  await jobRef.set({
    stageIndex: STAGES.length, deletedCount,
    status: 'complete', completedAt: now(), updatedAt: now()
  }, { merge: true });
  return { complete: true, deletedCount };
}

module.exports = { PAGE_SIZE, RESERVED_UIDS, STAGES, buildStageQuery, deleteStagePage, processDeletion };
