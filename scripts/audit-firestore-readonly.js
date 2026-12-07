/**
 * Map Music Pro — auditoria Firestore estritamente somente leitura.
 *
 * Este arquivo contém somente operações de consulta (.get()).
 * Não importa nem chama batch, set, create, update, delete ou operações de migração.
 *
 * Executar em ambiente confiável com Application Default Credentials:
 *   node scripts/audit-firestore-readonly.js --project map-music-eb8aa
 *
 * Recomendação IAM: usar identidade dedicada com permissão somente leitura
 * no Firestore (por exemplo, roles/datastore.viewer), sem permissões de escrita.
 */

'use strict';

const TARGET_PROJECT = 'map-music-eb8aa';
const PAGE_SIZE = 400;

function parseArgs(argv) {
  const options = { project: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--project') options.project = argv[++i] || null;
    else if (arg.startsWith('--project=')) options.project = arg.slice('--project='.length);
    else throw new Error('Argumento desconhecido ou incompleto: ' + arg);
  }
  return options;
}

function printHelp() {
  console.log('Auditoria Firestore somente leitura — Map Music Pro');
  console.log('Uso: node scripts/audit-firestore-readonly.js --project ' + TARGET_PROJECT);
  console.log('Coleções consultadas: usuarios, amigos, shows_voc, letras_voc, perfis_publicos e perfis_links.');
  console.log('O relatório contém somente totais e categorias, sem dados pessoais.');
  console.log('Nenhuma gravação, atualização ou exclusão é executada por este script.');
}

function validateEnvironment(options) {
  if (options.project !== TARGET_PROJECT) {
    throw new Error('Informe explicitamente --project ' + TARGET_PROJECT + '.');
  }
  for (const envName of ['GCLOUD_PROJECT', 'GOOGLE_CLOUD_PROJECT']) {
    const envProject = process.env[envName];
    if (envProject && envProject !== TARGET_PROJECT) {
      throw new Error('Projeto do ambiente diverge do projeto permitido. Execução bloqueada.');
    }
  }
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('FIRESTORE_EMULATOR_HOST está definido. Remova-o para auditar o projeto real.');
  }
}

async function scanCollection(db, admin, collectionName, onDocument) {
  let lastDoc = null;
  let scanned = 0;
  while (true) {
    let query = db.collection(collectionName)
      .orderBy(admin.firestore.FieldPath.documentId())
      .limit(PAGE_SIZE);
    if (lastDoc) query = query.startAfter(lastDoc);
    const page = await query.get();
    if (page.empty) break;
    for (const doc of page.docs) {
      scanned++;
      onDocument(doc.id, doc.data() || {});
    }
    lastDoc = page.docs[page.docs.length - 1];
    if (page.size < PAGE_SIZE) break;
  }
  return scanned;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) return printHelp();
  validateEnvironment(options);

  const {
    validatePublicProfileSource,
    createProfileAuditAccumulator,
    createOwnedCollectionAuditAccumulator,
    isValidUserDocumentId
  } = require('./migration-helpers');

  const admin = require('firebase-admin');
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      projectId: TARGET_PROJECT
    });
  }

  const appProject = admin.app().options.projectId;
  if (appProject !== TARGET_PROJECT) {
    throw new Error('Projeto Firebase efetivo não corresponde ao destino permitido.');
  }

  const db = admin.firestore();
  const validUserIds = new Set();
  const profileAudit = createProfileAuditAccumulator();
  let userDocumentsScanned = 0;
  let invalidUserDocumentIds = 0;

  console.log('MODO: AUDITORIA SOMENTE LEITURA');
  console.log('Projeto: ' + TARGET_PROJECT);
  console.log('Nenhuma operação de gravação será executada.');

  await scanCollection(db, admin, 'usuarios', (uid, source) => {
    userDocumentsScanned++;
    if (!isValidUserDocumentId(uid)) {
      invalidUserDocumentIds++;
      return;
    }
    validUserIds.add(uid);
    profileAudit.add(uid, source);
  });

  const amigosAudit = {
    scanned: 0,
    docsWithKnownUidInId: 0,
    docsWithTwoKnownUidParts: 0,
    docsWithKnownUidInData: 0,
    docsWithKnownUidInReference: 0,
    fieldCounts: Object.create(null),
    uidValueFieldCounts: Object.create(null),
    uidReferenceFieldCounts: Object.create(null)
  };
  function inspectAmigosValue(value, fieldPath, documentState) {
    // DocumentReference é tratado explicitamente: inspeciona somente o path
    // exato usuarios/{uid}, sem percorrer propriedades internas do SDK nem logar o UID.
    if (value && typeof value === 'object'
        && value.constructor && value.constructor.name === 'DocumentReference'
        && typeof value.path === 'string') {
      const segments = value.path.split('/');
      if (segments.length === 2 && segments[0] === 'usuarios' && validUserIds.has(segments[1])) {
        amigosAudit.uidReferenceFieldCounts[fieldPath] =
          (amigosAudit.uidReferenceFieldCounts[fieldPath] || 0) + 1;
        documentState.hasKnownUidInReference = true;
      }
      return;
    }
    if (typeof value === 'string') {
      if (validUserIds.has(value)) {
        amigosAudit.uidValueFieldCounts[fieldPath] = (amigosAudit.uidValueFieldCounts[fieldPath] || 0) + 1;
        documentState.hasKnownUidInData = true;
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) inspectAmigosValue(item, fieldPath + '[]', documentState);
      return;
    }
    if (value && typeof value === 'object') {
      const prototype = Object.getPrototypeOf(value);
      // Somente mapas simples são percorridos. Timestamp, GeoPoint e DocumentReference
      // são tipos do SDK e não devem ser explorados como mapas recursivos.
      if (prototype !== Object.prototype && prototype !== null) return;
      for (const nestedValue of Object.values(value)) {
        // Não expor chaves de mapas: elas podem ser UIDs ou outros identificadores.
        const nestedPath = fieldPath ? fieldPath + '.*' : '*';
        amigosAudit.fieldCounts[nestedPath] = (amigosAudit.fieldCounts[nestedPath] || 0) + 1;
        inspectAmigosValue(nestedValue, nestedPath, documentState);
      }
    }
  }
  const amigosScanned = await scanCollection(db, admin, 'amigos', (id, source) => {
    amigosAudit.scanned++;
    const documentState = { hasKnownUidInData: false, hasKnownUidInReference: false };
    for (const [field, value] of Object.entries(source)) {
      amigosAudit.fieldCounts[field] = (amigosAudit.fieldCounts[field] || 0) + 1;
      inspectAmigosValue(value, field, documentState);
    }
    if (documentState.hasKnownUidInData) amigosAudit.docsWithKnownUidInData++;
    if (documentState.hasKnownUidInReference) amigosAudit.docsWithKnownUidInReference++;
    let hasKnownUid = false;
    let hasKnownPair = false;
    for (let separator = id.indexOf('_'); separator !== -1; separator = id.indexOf('_', separator + 1)) {
      const left = id.slice(0, separator);
      const right = id.slice(separator + 1);
      const leftKnown = validUserIds.has(left);
      const rightKnown = validUserIds.has(right);
      if (leftKnown || rightKnown) hasKnownUid = true;
      if (leftKnown && rightKnown) hasKnownPair = true;
    }
    if (hasKnownUid) amigosAudit.docsWithKnownUidInId++;
    if (hasKnownPair) amigosAudit.docsWithTwoKnownUidParts++;
  });

  const destinationAudit = {
    perfis_publicos: { scanned: 0, matchingUser: 0, orphaned: 0 },
    perfis_links: { scanned: 0, matchingUser: 0, orphaned: 0 }
  };
  for (const collectionName of Object.keys(destinationAudit)) {
    await scanCollection(db, admin, collectionName, (uid) => {
      const report = destinationAudit[collectionName];
      report.scanned++;
      if (validUserIds.has(uid)) report.matchingUser++;
      else report.orphaned++;
    });
  }

  const showsAudit = createOwnedCollectionAuditAccumulator();
  const letrasAudit = createOwnedCollectionAuditAccumulator();

  const showsScanned = await scanCollection(db, admin, 'shows_voc',
    (id, source) => showsAudit.add(id, source, validUserIds));
  const letrasScanned = await scanCollection(db, admin, 'letras_voc',
    (id, source) => letrasAudit.add(id, source, validUserIds));

  const profileReport = profileAudit.report();
  const showsReport = showsAudit.report();
  const letrasReport = letrasAudit.report();

  console.log('');
  console.log('RELATÓRIO AGREGADO — sem nomes, UIDs, IDs de documentos ou links');
  console.log('usuarios: examinados=' + userDocumentsScanned
    + '; IDs de documento inválidos/reservados=' + invalidUserDocumentIds);
  console.log('perfis: elegíveis=' + profileReport.eligible
    + '; inválidos=' + profileReport.invalid
    + '; links HTTPS válidos=' + profileReport.linksValid
    + '; links inválidos=' + profileReport.linksInvalid
    + '; profileIds duplicados=' + profileReport.duplicateProfileIds
    + '; nomes de usuário duplicados=' + profileReport.duplicateUsernames);
  console.log('perfis — categorias: ' + JSON.stringify(profileReport.issueCounts));
  console.log('shows_voc: examinados=' + showsScanned
    + '; proprietários explícitos=' + showsReport.explicit
    + '; inferidos sem ambiguidade=' + showsReport.inferred
    + '; para revisão=' + showsReport.skipped);
  console.log('shows_voc — categorias: ' + JSON.stringify(showsReport.issueCounts));
  console.log('letras_voc: examinados=' + letrasScanned
    + '; proprietários explícitos=' + letrasReport.explicit
    + '; inferidos sem ambiguidade=' + letrasReport.inferred
    + '; para revisão=' + letrasReport.skipped);
  console.log('letras_voc — categorias: ' + JSON.stringify(letrasReport.issueCounts));
  console.log('amigos: examinados=' + amigosScanned
    + '; IDs com UID conhecido=' + amigosAudit.docsWithKnownUidInId
    + '; IDs com dois UIDs atuais=' + amigosAudit.docsWithTwoKnownUidParts
    + '; documentos com UID em dados (incluindo estruturas aninhadas)=' + amigosAudit.docsWithKnownUidInData
    + '; documentos com referência para UID atual=' + amigosAudit.docsWithKnownUidInReference);
  console.log('amigos — frequência de campos: ' + JSON.stringify(amigosAudit.fieldCounts));
  console.log('amigos — campos com valor igual a UID atual: ' + JSON.stringify(amigosAudit.uidValueFieldCounts));
  console.log('amigos — campos com referência para UID atual: ' + JSON.stringify(amigosAudit.uidReferenceFieldCounts));
  for (const [collectionName, report] of Object.entries(destinationAudit)) {
    console.log(collectionName + ': examinados=' + report.scanned
      + '; com UID em usuarios=' + report.matchingUser
      + '; sem UID correspondente=' + report.orphaned);
  }
  console.log('');
  console.log('AUDITORIA CONCLUÍDA. Nenhum documento foi criado, alterado ou apagado.');
}

main().catch(error => {
  console.error('AUDITORIA INTERROMPIDA. Nenhuma gravação foi executada.');
  console.error(error && error.message ? error.message : 'Erro desconhecido');
  process.exitCode = 1;
});
