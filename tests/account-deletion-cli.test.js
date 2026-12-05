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
