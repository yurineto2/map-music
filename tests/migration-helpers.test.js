'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  inferLegacyOwnerUid,
  validatePublicProfileSource,
  validateSocialLink,
  validateApplyGate
} = require('../scripts/migration-helpers');

test('migração infere proprietário quando existe um único prefixo UID_', () => {
  assert.deepEqual(inferLegacyOwnerUid('uid-alice_show-1', new Set(['uid-alice', 'uid-bob'])), { ownerUid: 'uid-alice', ambiguous: false });
});
test('migração recusa prefixos de proprietário ambíguos', () => {
  assert.deepEqual(inferLegacyOwnerUid('abc_def_show-1', new Set(['abc', 'abc_def'])), { ownerUid: '', ambiguous: true });
});
test('migração não infere proprietário sem correspondência exata de limite', () => {
  assert.deepEqual(inferLegacyOwnerUid('alice-show-1', new Set(['alice'])), { ownerUid: '', ambiguous: false });
});
test('migração aceita somente IDs de documento com separador UID_', () => {
  assert.deepEqual(inferLegacyOwnerUid('alice_show-1', new Set(['alice', 'ali'])), { ownerUid: 'alice', ambiguous: false });
});

test('perfil público válido respeita os limites das regras Firestore', () => {
  assert.equal(validatePublicProfileSource({ nome: 'Ana', fotoPosX: 50, fotoZoom: 2 }).valid, true);
});
test('perfil sem identificador público é rejeitado', () => {
  assert.deepEqual(validatePublicProfileSource({ instrumento: 'Voz' }).issues, ['missing_public_identity']);
});
test('perfil com campo acima do limite é rejeitado', () => {
  assert.ok(validatePublicProfileSource({ nome: 'A'.repeat(81) }).issues.includes('too_long:nome'));
});
test('perfil com tipo numérico incorreto é rejeitado', () => {
  assert.ok(validatePublicProfileSource({ nome: 'Ana', fotoZoom: '2' }).issues.includes('invalid_type:fotoZoom'));
});
test('perfil com posição fora do intervalo é rejeitado', () => {
  assert.ok(validatePublicProfileSource({ nome: 'Ana', fotoPosX: 101 }).issues.includes('out_of_range:fotoPosX'));
});
test('link social é normalizado para HTTPS', () => {
  assert.deepEqual(validateSocialLink('example.com/perfil'), { valid: true, normalized: 'https://example.com/perfil' });
});
test('link social com credenciais é rejeitado', () => {
  assert.equal(validateSocialLink('https://user:pass@example.com').valid, false);
});
test('APPLY é bloqueado sem a chave explícita de gravação', () => {
  const options = { apply: true, project: 'map-music-eb8aa', confirmBackup: true, backupReference: 'gs://backup/1234' };
  assert.deepEqual(validateApplyGate(options, {}), { allowed: false, reason: 'production_write_kill_switch' });
});
test('APPLY é bloqueado quando projeto do ambiente diverge', () => {
  const options = { apply: true, project: 'map-music-eb8aa', confirmBackup: true, backupReference: 'gs://backup/1234' };
  assert.deepEqual(validateApplyGate(options, { MAP_MUSIC_ALLOW_PRODUCTION_MIGRATION: 'I_UNDERSTAND_PRODUCTION_WRITES', GCLOUD_PROJECT: 'outro-projeto' }), { allowed: false, reason: 'environment_project_mismatch' });
});
test('DRY-RUN não exige chave de gravação', () => {
  assert.deepEqual(validateApplyGate({ apply: false }, {}), { allowed: true });
});

test('APPLY permanece bloqueado mesmo com projeto e backup declarados até existir rollback', () => {
  const options = { apply: true, project: 'map-music-eb8aa', confirmBackup: true, backupReference: 'gs://backup/1234' };
  const env = { MAP_MUSIC_ALLOW_PRODUCTION_MIGRATION: 'I_UNDERSTAND_PRODUCTION_WRITES' };
  assert.deepEqual(validateApplyGate(options, env), { allowed: false, reason: 'apply_temporarily_disabled_until_preflight_and_rollback' });
});
