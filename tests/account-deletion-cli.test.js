'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { argsOf } = require('../scripts/process-account-deletion');

test('Spark deletion CLI defaults to read-only preview', () => {
  const args = argsOf(['node', 'script', '--uid', 'user-123']);
  assert.equal(args.uid, 'user-123');
  assert.equal(args.apply, undefined);
  assert.equal(args.backupConfirmed, undefined);
});

test('Spark deletion CLI parses explicit apply and backup confirmation', () => {
  const args = argsOf([
    'node', 'script', '--uid', 'user-123',
    '--apply', '--confirm-uid', 'user-123', '--backup-confirmed'
  ]);
  assert.equal(args.apply, true);
  assert.equal(args['confirm-uid'], 'user-123');
  assert.equal(args.backupConfirmed, true);
});

test('Spark deletion CLI rejects missing argument values', () => {
  assert.throws(() => argsOf(['node', 'script', '--uid']), /Valor ausente/);
});

test('Spark deletion CLI rejects unknown arguments', () => {
  assert.throws(() => argsOf(['node', 'script', '--force']), /Argumento desconhecido/);
});


test('Spark CLI preview uses the default output writer without recursion', async () => {
  const { main } = require('../scripts/process-account-deletion');
  const lines = [];
  const originalWrite = process.stdout.write;
  process.stdout.write = function (value) { lines.push(String(value)); return true; };

  const emptySnapshot = { docs: [] };
  const docRef = { get: async () => ({ exists: false, ...emptySnapshot }) };
  const db = {
    collection: () => ({
      doc: () => docRef,
      where: () => ({ limit: () => ({ get: async () => emptySnapshot }) })
    }),
    collectionGroup: () => ({
      where: () => ({ limit: () => ({ get: async () => emptySnapshot }) })
    })
  };
  const auth = { getUser: async uid => ({ uid, customClaims: {} }) };

  try {
    await main(['node', 'script', '--uid', 'user-123'], {
      initializeApp: () => ({}),
      applicationDefault: () => ({}),
      getAuth: () => auth,
      getFirestore: () => db
    });
  } finally {
    process.stdout.write = originalWrite;
  }

  assert.ok(lines.some(line => line.includes('PRÉVIA SOMENTE LEITURA')));
  assert.ok(lines.some(line => line.includes('Nenhum dado foi alterado')));
});
