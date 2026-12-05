'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const auditScript = fs.readFileSync(
  path.join(__dirname, '..', 'scripts', 'audit-firestore-readonly.js'),
  'utf8'
);

test('auditoria Firestore não contém chamadas de gravação ou exclusão', () => {
  // Object.create(null) é um construtor JavaScript seguro para mapas de contagem,
  // não uma chamada de gravação do Firestore.
  assert.doesNotMatch(auditScript, /(?<!Object)\.(?:set|create|update|delete)\s*\(/);
  assert.doesNotMatch(auditScript, /\.batch\s*\(|runTransaction|FieldValue\.delete/);
});

test('auditoria exige projeto explícito e recusa emulador acidental', () => {
  assert.match(auditScript, /options\.project !== TARGET_PROJECT/);
  assert.match(auditScript, /FIRESTORE_EMULATOR_HOST/);
  assert.match(auditScript, /map-music-eb8aa/);
});

test('auditoria consulta somente as coleções previstas', () => {
  const collections = [...auditScript.matchAll(/scanCollection\(db,\s*admin,\s*'([^']+)'/g)]
    .map(match => match[1])
    .sort();
  assert.deepEqual(collections, ['amigos', 'letras_voc', 'shows_voc', 'usuarios']);
  assert.match(auditScript, /perfis_publicos/);
  assert.match(auditScript, /perfis_links/);
  assert.match(auditScript, /isValidUserDocumentId\(uid\)/);
  assert.match(auditScript, /Coleções consultadas: usuarios, amigos, shows_voc, letras_voc, perfis_publicos e perfis_links/);
});

test('auditoria de amigos percorre mapas e listas aninhadas sem expor valores', () => {
  assert.match(auditScript, /function inspectAmigosValue\(value, fieldPath, documentState\)/);
  assert.match(auditScript, /Array\.isArray\(value\)/);
  assert.match(auditScript, /fieldPath \+ '\[\]'/);
  assert.match(auditScript, /documentState\.hasKnownUidInData/);
  assert.match(auditScript, /Object\.values\(value\)/);
  assert.match(auditScript, /Object\.getPrototypeOf\(value\)/);
  assert.match(auditScript, /prototype !== Object\.prototype && prototype !== null/);
  assert.match(auditScript, /DocumentReference/);
  assert.match(auditScript, /value\.constructor\.name === 'DocumentReference'/);
  assert.match(auditScript, /segments\[0\] === 'usuarios'/);
  assert.match(auditScript, /docsWithKnownUidInReference/);
  assert.match(auditScript, /uidReferenceFieldCounts/);
  assert.match(auditScript, /fieldPath \+ '\.\*'/);
  assert.doesNotMatch(auditScript, /fieldPath \+ '\.' \+ key/);
  assert.match(auditScript, /Não expor chaves de mapas/);
  assert.match(auditScript, /estruturas aninhadas/);
});
