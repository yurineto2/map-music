'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  inferLegacyOwnerUid,
  validatePublicProfileSource,
  validateSocialLink,
  validateApplyGate,
  auditOwnedDocument,
  createOwnedCollectionAuditAccumulator,
  isValidUserDocumentId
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

test('perfil com duas imagens grandes é recusado antes de exceder o limite seguro do documento', () => {
  const source = {
    nome: 'Ana',
    foto: 'a'.repeat(500000),
    bannerFoto: 'b'.repeat(500000)
  };
  const result = validatePublicProfileSource(source, 'uid-ana');
  assert.equal(result.valid, false);
  assert.ok(result.estimatedBytes > 900000);
  assert.ok(result.issues.includes('too_large:estimated_public_profile_bytes'));
});

test('perfil com uma imagem dentro do limite conservador continua elegível', () => {
  const result = validatePublicProfileSource({
    nome: 'Ana',
    foto: 'a'.repeat(500000)
  }, 'uid-ana');
  assert.equal(result.valid, true);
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

test('auditoria aceita proprietário explícito somente com UID válido e prefixo correspondente', () => {
  const users = new Set(['uid-a', 'uid-b']);
  assert.deepEqual(auditOwnedDocument('uid-a_show-1', { ownerUid: 'uid-a' }, users), { eligible: true, ownerUid: 'uid-a', method: 'explicit', issue: '' });
  assert.equal(auditOwnedDocument('uid-a_show-1', { ownerUid: 'uid-b' }, users).issue, 'document_id_owner_mismatch');
  assert.equal(auditOwnedDocument('uid-a_show-1', { ownerUid: 'uid-x' }, users).issue, 'owner_not_found');
  assert.equal(auditOwnedDocument('uid-a_show-1', { ownerUid: ' uid-a ' }, users).issue, 'invalid_owner_uid');
});
test('auditoria classifica IDs legados ambíguos, sem correspondência e malformados', () => {
  const users = new Set(['abc', 'abc_def']);
  assert.equal(auditOwnedDocument('abc_def_show-1', {}, users).issue, 'ambiguous_legacy_owner');
  assert.equal(auditOwnedDocument('unknown_show-1', {}, users).issue, 'legacy_owner_unresolved');
  assert.equal(auditOwnedDocument('malformed', {}, users).issue, 'malformed_legacy_document_id');
});
test('auditoria agregada separa proprietários explícitos, inferidos e documentos para revisão', () => {
  const audit = createOwnedCollectionAuditAccumulator();
  const users = new Set(['uid-a', 'uid-b']);
  audit.add('uid-a_show-1', { ownerUid: 'uid-a' }, users);
  audit.add('uid-b_show-2', {}, users);
  audit.add('unknown_show-3', {}, users);
  const report = audit.report();
  assert.equal(report.scanned, 3);
  assert.equal(report.eligible, 2);
  assert.equal(report.explicit, 1);
  assert.equal(report.inferred, 1);
  assert.equal(report.skipped, 1);
  assert.equal(report.issueCounts.legacy_owner_unresolved, 1);
  assert.equal(JSON.stringify(report).includes('uid-a'), false);
});

test('IDs locais e administrativos reservados não são usuários migráveis', () => {
  for (const uid of ['admin', 'admin_local', 'local', '', 'invalid/id']) {
    assert.equal(isValidUserDocumentId(uid), false, uid);
  }
  assert.equal(isValidUserDocumentId('firebase-user-123'), true);
});
