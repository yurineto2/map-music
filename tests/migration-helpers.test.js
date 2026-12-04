'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { inferLegacyOwnerUid } = require('../scripts/migration-helpers');

test('migração infere proprietário quando existe um único prefixo UID_', () => {
  assert.deepEqual(
    inferLegacyOwnerUid('uid-alice_show-1', new Set(['uid-alice', 'uid-bob'])),
    { ownerUid: 'uid-alice', ambiguous: false }
  );
});

test('migração recusa prefixos de proprietário ambíguos', () => {
  assert.deepEqual(
    inferLegacyOwnerUid('abc_def_show-1', new Set(['abc', 'abc_def'])),
    { ownerUid: '', ambiguous: true }
  );
});

test('migração não infere proprietário sem correspondência exata de limite', () => {
  assert.deepEqual(
    inferLegacyOwnerUid('alice-show-1', new Set(['alice'])),
    { ownerUid: '', ambiguous: false }
  );
});

test('migração aceita somente IDs de documento com separador UID_', () => {
  assert.deepEqual(
    inferLegacyOwnerUid('alice_show-1', new Set(['alice', 'ali'])),
    { ownerUid: 'alice', ambiguous: false }
  );
});
