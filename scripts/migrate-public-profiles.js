/**
 * Map Music Pro — migração de perfis públicos e links de amigos.
 *
 * Requer firebase-admin instalado e Application Default Credentials
 * configuradas em ambiente confiável (por exemplo, Google Cloud Shell).
 *
 * Segurança:
 * - O projeto de destino é fixado em map-music-eb8aa.
 * - Por padrão, executa somente simulação (dry-run).
 * - APPLY exige --project explícito, --confirm-backup e --backup-reference.
 * - A referência do backup é registrada no log, mas NÃO é validada pelo script.
 * - Nunca apaga nem modifica documentos da coleção usuarios.
 * - Nunca copia e-mail, status, PIN ou campos administrativos.
 * - Não imprime dados pessoais nos logs.
 *
 * Uso:
 *   node scripts/migrate-public-profiles.js
 *   node scripts/migrate-public-profiles.js --help
 *   node scripts/migrate-public-profiles.js --apply --project map-music-eb8aa \
 *     --confirm-backup --backup-reference "gs://bucket/caminho-do-backup"
 */

'use strict';

const TARGET_PROJECT = 'map-music-eb8aa';
const PAGE_SIZE = 400;
const MAX_BATCH_WRITES = 450;

const PUBLIC_FIELDS = [
  'nome',
  'nomeUsuario',
  'instrumento',
  'profileId',
  'foto',
  'fotoOffX',
  'fotoOffY',
  'fotoPosX',
  'fotoPosY',
  'fotoZoom',
  'bannerFoto',
  'bannerUrl',
  'banner',
  'bannerOffX',
  'bannerOffY',
  'bannerPosX',
  'bannerPosY',
  'bannerZoom'
];

function parseArgs(argv) {
  const options = {
    apply: false,
    help: false,
    project: null,
    confirmBackup: false,
    backupReference: null
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--apply') {
      options.apply = true;
    } else if (arg === '--confirm-backup') {
      options.confirmBackup = true;
    } else if (arg === '--project') {
      options.project = argv[++i] || null;
    } else if (arg.startsWith('--project=')) {
      options.project = arg.slice('--project='.length);
    } else if (arg === '--backup-reference') {
      options.backupReference = argv[++i] || null;
    } else if (arg.startsWith('--backup-reference=')) {
      options.backupReference = arg.slice('--backup-reference='.length);
    } else {
      throw new Error('Argumento desconhecido ou incompleto: ' + arg);
    }
  }

  return options;
}

function printHelp() {
  console.log('Map Music Pro — migração segura de perfis');
  console.log('');
  console.log('DRY-RUN (padrão):');
  console.log('  node scripts/migrate-public-profiles.js');
  console.log('');
  console.log('APPLY (exige backup previamente realizado):');
  console.log('  node scripts/migrate-public-profiles.js --apply');
  console.log('    --project ' + TARGET_PROJECT);
  console.log('    --confirm-backup');
  console.log('    --backup-reference "IDENTIFICADOR-DO-BACKUP"');
  console.log('');
  console.log('A referência é registrada para auditoria, mas o script não');
  console.log('consegue verificar se o backup existe ou se pode ser restaurado.');
}

function validateOptions(options) {
  if (options.project && options.project !== TARGET_PROJECT) {
    throw new Error('Projeto recusado. O único projeto permitido é ' + TARGET_PROJECT + '.');
  }

  if (options.apply) {
    if (options.project !== TARGET_PROJECT) {
      throw new Error('APPLY bloqueado: informe explicitamente --project ' + TARGET_PROJECT + '.');
    }
    if (!options.confirmBackup) {
      throw new Error('APPLY bloqueado: confirme o backup com --confirm-backup.');
    }
    if (!options.backupReference || options.backupReference.trim().length < 8) {
      throw new Error('APPLY bloqueado: informe uma referência de backup válida com --backup-reference.');
    }
  }

  for (const envName of ['GCLOUD_PROJECT', 'GOOGLE_CLOUD_PROJECT']) {
    const envProject = process.env[envName];
    if (envProject && envProject !== TARGET_PROJECT) {
      throw new Error('Projeto do ambiente (' + envName + ') diverge do projeto permitido. Execução bloqueada.');
    }
  }
}

const options = parseArgs(process.argv.slice(2));
if (options.help) {
  printHelp();
  process.exit(0);
}
const { validatePublicProfileSource, validateSocialLink, validateApplyGate, createProfileAuditAccumulator, createOwnedCollectionAuditAccumulator } = require('./migration-helpers');

validateOptions(options);
const applyGate = validateApplyGate(options);
if (!applyGate.allowed) throw new Error('APPLY bloqueado pela proteção adicional: ' + applyGate.reason + '.');

const APPLY = options.apply;
const admin = require('firebase-admin');

if (!admin.apps.length) {
  admin.initializeApp({ projectId: TARGET_PROJECT });
}

const appProject = admin.app().options.projectId;
if (appProject !== TARGET_PROJECT) {
  throw new Error('Projeto Firebase efetivo não corresponde ao destino permitido. Execução bloqueada.');
}

const db = admin.firestore();

function buildPublicProfile(uid, source) {
  const result = {
    uid,
    atualizadoEm: Date.now()
  };

  for (const field of PUBLIC_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(source, field)) {
      result[field] = source[field];
    }
  }

  const name = String(result.nomeUsuario || result.nome || '').trim();
  if (name) result.nomeLower = name.toLowerCase();
  else if (source.nomeLower) result.nomeLower = String(source.nomeLower).toLowerCase();

  return result;
}

async function migrateOwnedCollection(collectionName, validUserIds) {
  let lastDoc = null;
  const audit = createOwnedCollectionAuditAccumulator();
  while (true) {
    let query = db.collection(collectionName).orderBy(admin.firestore.FieldPath.documentId()).limit(PAGE_SIZE);
    if (lastDoc) query = query.startAfter(lastDoc);
    const page = await query.get();
    if (page.empty) break;
    for (const doc of page.docs) audit.add(doc.id, doc.data() || {}, validUserIds);
    lastDoc = page.docs[page.docs.length - 1];
    if (page.size < PAGE_SIZE) break;
  }
  return { collection: collectionName, ...audit.report() };
}

async function main() {
  let lastDoc = null;
  let scanned = 0;
  let eligible = 0;
  let links = 0;
  let skipped = 0;
  let invalidProfiles = 0;
  let invalidLinks = 0;
  const validUserIds = new Set();
  const profileAudit = createProfileAuditAccumulator();
  const migrationCandidates = [];

  console.log(APPLY
    ? 'MODO APPLY: serão gravados somente documentos derivados e ownerUid elegíveis.'
    : 'MODO DRY-RUN: nenhuma gravação será realizada.');
  console.log('Projeto de destino: ' + TARGET_PROJECT);
  if (APPLY) {
    console.log('Backup declarado pelo operador: ' + options.backupReference.trim());
    console.log('ATENÇÃO: a existência e a restaurabilidade do backup não foram verificadas pelo script.');
  }
  console.log('A coleção usuarios será somente lida e nunca será alterada.');

  while (true) {
    let query = db.collection('usuarios')
      .orderBy(admin.firestore.FieldPath.documentId())
      .limit(PAGE_SIZE);
    if (lastDoc) query = query.startAfter(lastDoc);

    const page = await query.get();
    if (page.empty) break;

    for (const doc of page.docs) {
      scanned++;
      const uid = doc.id;
      const source = doc.data() || {};

      if (!uid || uid.includes('/') || uid === 'admin' || uid === 'admin_local') {
        skipped++;
        continue;
      }
      validUserIds.add(uid);
      profileAudit.add(uid, source);

      const profileValidation = validatePublicProfileSource(source, uid);
      if (!profileValidation.valid) {
        invalidProfiles++;
        skipped++;
        continue;
      }
      const publicProfile = buildPublicProfile(uid, source);
      const socialLink = validateSocialLink(source.link);
      if (!socialLink.valid) invalidLinks++;

      eligible++;
      if (socialLink.valid && socialLink.normalized) links++;

      migrationCandidates.push({
        uid,
        publicProfile,
        socialLink: socialLink.valid ? socialLink.normalized : ''
      });
    }

    lastDoc = page.docs[page.docs.length - 1];
    if (page.size < PAGE_SIZE) break;
  }

  // Pré-validação dos destinos: nenhum documento existente será sobrescrito.
  // A leitura completa termina antes de qualquer tentativa de gravação.
  let existingPublicTargets = 0;
  let existingLinkTargets = 0;
  const destinationConflicts = [];
  for (let offset = 0; offset < migrationCandidates.length; offset += PAGE_SIZE) {
    const slice = migrationCandidates.slice(offset, offset + PAGE_SIZE);
    const refs = [];
    for (const candidate of slice) {
      refs.push(db.collection('perfis_publicos').doc(candidate.uid));
      if (candidate.socialLink) refs.push(db.collection('perfis_links').doc(candidate.uid));
    }
    for (let refOffset = 0; refOffset < refs.length; refOffset += PAGE_SIZE) {
      const refSlice = refs.slice(refOffset, refOffset + PAGE_SIZE);
      const snapshots = await db.getAll(...refSlice);
      for (const snap of snapshots) {
        if (!snap.exists) continue;
        const isLink = snap.ref.parent.id === 'perfis_links';
        if (isLink) existingLinkTargets++;
        else existingPublicTargets++;
        destinationConflicts.push(isLink ? 'existing_public_link_target' : 'existing_public_profile_target');
      }
    }
  }

  const shows = await migrateOwnedCollection('shows_voc', validUserIds);
  const letras = await migrateOwnedCollection('letras_voc', validUserIds);

  const audit = profileAudit.report();
  console.log('Relatório de pré-auditoria (sem dados pessoais):');
  console.log('Perfis examinados: ' + audit.scanned + '; elegíveis: ' + audit.eligible + '; inválidos: ' + audit.invalid);
  console.log('Links válidos: ' + audit.linksValid + '; links inválidos: ' + audit.linksInvalid);
  console.log('IDs públicos duplicados: ' + audit.duplicateProfileIds + '; nomes de usuário duplicados: ' + audit.duplicateUsernames);
  console.log('Categorias de inconsistência: ' + JSON.stringify(audit.issueCounts));

  console.log('Resumo da migração:');
  console.log('Documentos de usuários examinados: ' + scanned);
  console.log('Perfis públicos elegíveis: ' + eligible);
  console.log('Links sociais separados: ' + links);
  console.log('Documentos ignorados: ' + skipped);
  console.log('Perfis inválidos por tipo/tamanho/identidade: ' + invalidProfiles);
  console.log('Links sociais inválidos (não serão copiados): ' + invalidLinks);
  console.log('Modo: ' + (APPLY ? 'APPLY' : 'DRY-RUN'));
  console.log('Nenhum documento da coleção usuarios foi apagado ou alterado.');

  console.log('Destinos já existentes — perfis públicos: ' + existingPublicTargets + '; links: ' + existingLinkTargets);
  console.log('Conflitos de destino detectados: ' + destinationConflicts.length);
  [shows, letras].forEach(function(result) {
    console.log(result.collection + ' — examinados: ' + result.scanned
      + '; proprietários explícitos válidos: ' + result.explicit
      + '; proprietários inferidos sem ambiguidade: ' + result.inferred
      + '; documentos para revisão: ' + result.skipped);
    console.log(result.collection + ' — categorias de inconsistência: ' + JSON.stringify(result.issueCounts));
  });

  const blockers = [];
  if (audit.invalid > 0) blockers.push('invalid_profiles');
  if (audit.duplicateProfileIds > 0) blockers.push('duplicate_profile_ids');
  if (audit.duplicateUsernames > 0) blockers.push('duplicate_usernames');
  if (existingPublicTargets > 0 || existingLinkTargets > 0) blockers.push('existing_destination_documents');
  if (shows.skipped > 0 || letras.skipped > 0) blockers.push('legacy_documents_require_review');
  if (blockers.length) console.log('Bloqueios da pré-validação: ' + blockers.join(', '));
  else console.log('Pré-validação de dados e destinos sem conflitos detectados.');

  if (APPLY) {
    if (blockers.length) throw new Error('APPLY recusado pela pré-validação: ' + blockers.join(', ') + '.');
    throw new Error('APPLY continua bloqueado até existir backup restaurável e rollback automatizado verificado.');
  }
  console.log('Simulação concluída. Nenhuma gravação foi realizada.');
}

main().catch(function(error) {
  console.error('Migração interrompida. Nenhuma exclusão foi executada.');
  console.error(error && error.message ? error.message : 'Erro desconhecido');
  process.exitCode = 1;
});
