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
const { inferLegacyOwnerUid, validatePublicProfileSource, validateSocialLink, validateApplyGate, createProfileAuditAccumulator } = require('./migration-helpers');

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
  let scanned = 0;
  let eligible = 0;
  let skipped = 0;
  let ambiguous = 0;
  let batch = db.batch();
  let batchWrites = 0;

  while (true) {
    let query = db.collection(collectionName)
      .orderBy(admin.firestore.FieldPath.documentId())
      .limit(PAGE_SIZE);
    if (lastDoc) query = query.startAfter(lastDoc);

    const page = await query.get();
    if (page.empty) break;

    for (const doc of page.docs) {
      scanned++;
      const source = doc.data() || {};
      let ownerUid = typeof source.ownerUid === 'string' ? source.ownerUid : '';

      if (ownerUid) {
        if (!validUserIds.has(ownerUid) || !doc.id.startsWith(ownerUid + '_')) {
          skipped++;
          continue;
        }
      } else {
        // IDs legados usam o formato UID_ID. Só inferimos quando há um único
        // UID possível; prefixos ambíguos nunca recebem proprietário por suposição.
        const inferred = inferLegacyOwnerUid(doc.id, validUserIds);
        if (inferred.ambiguous) {
          ambiguous++;
          skipped++;
          continue;
        }
        ownerUid = inferred.ownerUid;
        if (!ownerUid) {
          skipped++;
          continue;
        }
      }

      eligible++;
      if (!source.ownerUid && APPLY) {
        batch.set(doc.ref, { ownerUid }, { merge: true });
        batchWrites++;
        if (batchWrites >= MAX_BATCH_WRITES) {
          await batch.commit();
          batch = db.batch();
          batchWrites = 0;
        }
      }
    }

    lastDoc = page.docs[page.docs.length - 1];
    if (page.size < PAGE_SIZE) break;
  }

  if (APPLY && batchWrites > 0) await batch.commit();
  return { collection: collectionName, scanned, eligible, skipped, ambiguous };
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
  let batch = db.batch();
  let batchWrites = 0;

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

      const profileValidation = validatePublicProfileSource(source);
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

      if (APPLY) {
        // Remove campos privados/legados que possam existir em perfis_publicos
        // de versões anteriores. O link social passa a viver em perfis_links.
        const publicUpdate = { ...publicProfile };
        [
          'email', 'status', 'pin', 'senha', 'password', 'link', 'idToken',
          'refreshToken', 'expiresAt', 'admin', 'isAdmin', 'role',
          'acessoExpiraEm', 'statusEm'
        ].forEach(function(field) {
          publicUpdate[field] = admin.firestore.FieldValue.delete();
        });
        batch.set(db.collection('perfis_publicos').doc(uid), publicUpdate, { merge: true });
        batchWrites++;

        if (batchWrites >= MAX_BATCH_WRITES) {
          await batch.commit();
          batch = db.batch();
          batchWrites = 0;
        }

        if (socialLink.valid && socialLink.normalized) {
          batch.set(db.collection('perfis_links').doc(uid), {
            uid,
            link: socialLink.normalized,
            atualizadoEm: Date.now()
          }, { merge: true });
          batchWrites++;
        }

        if (batchWrites >= MAX_BATCH_WRITES) {
          await batch.commit();
          batch = db.batch();
          batchWrites = 0;
        }
      }
    }

    lastDoc = page.docs[page.docs.length - 1];
    if (page.size < PAGE_SIZE) break;
  }

  if (APPLY && batchWrites > 0) await batch.commit();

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

  const shows = await migrateOwnedCollection('shows_voc', validUserIds);
  const letras = await migrateOwnedCollection('letras_voc', validUserIds);
  [shows, letras].forEach(function(result) {
    console.log(result.collection + ' — examinados: ' + result.scanned
      + '; com proprietário identificado: ' + result.eligible
      + '; ignorados: ' + result.skipped
      + '; prefixos ambíguos: ' + result.ambiguous);
  });

  if (!APPLY) {
    console.log('Simulação concluída. Nenhuma gravação foi realizada.');
    console.log('A execução real permanece bloqueada até informar projeto e confirmação de backup.');
  }
}

main().catch(function(error) {
  console.error('Migração interrompida. Nenhuma exclusão foi executada.');
  console.error(error && error.message ? error.message : 'Erro desconhecido');
  process.exitCode = 1;
});
