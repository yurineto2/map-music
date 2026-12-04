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

test('pré-auditoria conta perfis inválidos e categorias sem expor dados', () => {
  const audit = require('../scripts/migration-helpers').createProfileAuditAccumulator();
  audit.add('u1', { nome: 'Ana', profileId: 'ABC123' });
  audit.add('u2', { nome: 'Bia', profileId: 'ABC123' });
  audit.add('u3', { instrumento: 'Voz' });
  const report = audit.report();
  assert.equal(report.scanned, 3);
  assert.equal(report.eligible, 2);
  assert.equal(report.invalid, 1);
  assert.equal(report.duplicateProfileIds, 1);
  assert.equal(report.issueCounts.missing_public_identity, 1);
  assert.equal(JSON.stringify(report).includes('Ana'), false);
});
test('pré-auditoria identifica nomes de usuário duplicados e links inválidos', () => {
  const audit = require('../scripts/migration-helpers').createProfileAuditAccumulator();
  audit.add('u1', { nome: 'Ana', nomeUsuario: 'ana', link: 'https://example.com' });
  audit.add('u2', { nome: 'Bia', nomeUsuario: 'ANA', link: 'https://user:pass@example.com' });
  const report = audit.report();
  assert.equal(report.duplicateUsernames, 1);
  assert.equal(report.linksValid, 1);
  assert.equal(report.linksInvalid, 1);
});

test('link social com espaços internos é rejeitado', () => {
  assert.equal(validateSocialLink('https://example.com/perfil com espaço').valid, false);
});
