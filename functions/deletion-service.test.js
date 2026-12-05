'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { STAGES, RESERVED_UIDS, buildStageQuery, deleteStagePage, processDeletion } = require('./deletion-service');

function fakeDb(queryDocs = {}) {
  const deleted = [];
  const queries = [];
  const makeDocRef = path => ({
    path,
    listCollections: async () => [],
    delete: async function () { deleted.push(this); }
  });
  const makeQuery = (path, filters = []) => {
    const get = async limit => {
      queries.push({ path, filters, limit: limit === undefined ? null : limit });
      const docs = queryDocs[path] || (path === 'salas'
        ? [{ id: '1234', ref: makeDocRef('salas/1234') }]
        : []);
      return { docs: limit ? docs.slice(0, limit) : docs };
    };
    return {
      where(field, op, value) { return makeQuery(path, [...filters, [field, op, value]]); },
      get: () => get(),
      limit(n) { return { get: () => get(n) }; }
    };
  };
  return {
    deleted, queries,
    collection(name) {
      return {
        where: (field, op, value) => makeQuery(name, [[field, op, value]]),
        doc(id) {
          return {
            get: async () => ({ exists: false, ref: makeDocRef(name + '/' + id) })
          };
        }
      };
    },
    collectionGroup(name) {
      return { where: (field, op, value) => makeQuery('collectionGroup:' + name, [[field, op, value]]) };
    },
    batch() {
      const refs = [];
      return { delete(ref) { refs.push(ref); }, commit: async () => { deleted.push(...refs); } };
    },
    recursiveDelete: async ref => { deleted.push(ref); }
  };
}

test('inventory stages include both directions of friendship and notifications', () => {
  assert.ok(STAGES.includes('friendRequestsOutgoing'));
  assert.ok(STAGES.includes('friendRequestsIncoming'));
  assert.ok(STAGES.includes('notificationsRecipient'));
  assert.ok(STAGES.includes('notificationsSender'));
});

test('owned room cleanup targets only rooms whose hostUid matches the account', async () => {
  const db = fakeDb();
  const query = await buildStageQuery(db, 'uid-a', 'ownedRooms');
  await query.get();
  assert.deepEqual(db.queries[0].filters, [['hostUid', '==', 'uid-a']]);
});

test('foreign room membership cleanup uses collection-group participant uid', async () => {
  const db = fakeDb();
  const query = await buildStageQuery(db, 'uid-a', 'foreignRoomMemberships');
  await query.get();
  assert.deepEqual(db.queries[0].filters, [['uid', '==', 'uid-a']]);
});

test('owned rooms are recursively removed only after host ownership query', async () => {
  const db = fakeDb();
  const result = await deleteStagePage({ db, uid: 'uid-a', stage: 'ownedRooms' });
  assert.equal(result.deleted, 1);
  assert.deepEqual(db.deleted.map(x => x.path), ['salas/1234']);
  assert.deepEqual(db.queries[0].filters, [['hostUid', '==', 'uid-a']]);
});

test('matching collection documents are actually fetched and deleted', async () => {
  const target = { id: 'msg-1', ref: { path: 'chat_global/msg-1' } };
  const db = fakeDb({ chat_global: [target] });
  const result = await deleteStagePage({ db, uid: 'uid-a', stage: 'globalChat' });
  assert.deepEqual(result, { done: false, deleted: 1 });
  assert.deepEqual(db.deleted, [target.ref]);
  assert.deepEqual(db.queries[0].filters, [['uid', '==', 'uid-a']]);
});

test('empty query result marks a stage complete without deleting unrelated documents', async () => {
  const db = fakeDb({ chat_global: [] });
  const result = await deleteStagePage({ db, uid: 'uid-a', stage: 'globalChat' });
  assert.deepEqual(result, { done: true, deleted: 0 });
  assert.deepEqual(db.deleted, []);
});

test('legacy vocal lyrics without ownerUid are not selected for deletion', async () => {
  const db = fakeDb();
  const query = await buildStageQuery(db, 'uid-a', 'vocalLyrics');
  await query.get();
  assert.deepEqual(db.queries[0].filters, [['ownerUid', '==', 'uid-a']]);
});

test('reserved account identifiers are protected', () => {
  assert.ok(RESERVED_UIDS.has('admin'));
  assert.ok(RESERVED_UIDS.has('admin_local'));
  assert.ok(RESERVED_UIDS.has('local'));
});

test('Auth deletion is not attempted until all data stages have completed', async () => {
  const db = fakeDb();
  const updates = [];
  const jobRef = {
    get: async () => ({ exists: true, data: () => ({ status: 'running', stageIndex: STAGES.length - 1, deletedCount: 4 }) }),
    set: async data => updates.push(data)
  };
  let authCalls = 0;
  const result = await processDeletion({
    db, uid: 'uid-a', actorUid: 'admin-a', jobRef,
    auth: { deleteUser: async () => { authCalls++; } }
  });
  assert.equal(authCalls, 1);
  assert.equal(result.complete, true);
  assert.equal(updates.at(-1).status, 'complete');
});

test('Auth user-not-found is treated as an idempotent retry', async () => {
  const db = fakeDb();
  const jobRef = {
    get: async () => ({ exists: true, data: () => ({ status: 'running', stageIndex: STAGES.length - 1, deletedCount: 0 }) }),
    set: async () => {}
  };
  const result = await processDeletion({
    db, uid: 'uid-a', actorUid: 'admin-a', jobRef,
    auth: { deleteUser: async () => { const e = new Error('missing'); e.code = 'auth/user-not-found'; throw e; } }
  });
  assert.equal(result.complete, true);
});
