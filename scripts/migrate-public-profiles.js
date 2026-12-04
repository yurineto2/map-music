/**
 * Map Music Pro — migração de perfis públicos e links de amigos.
 *
 * Requer firebase-admin instalado e Application Default Credentials
 * configuradas em ambiente confiável (por exemplo, Google Cloud Shell).
 *
 * Segurança:
 * - Por padrão, executa somente simulação (dry-run).
 * - Só grava quando recebe explicitamente --apply.
 * - Nunca apaga nem modifica documentos da coleção usuarios.
 * - Nunca copia e-mail, status, PIN ou campos administrativos.
 * - Não imprime dados pessoais nos logs.
 *
 * Uso:
 *   node scripts/migrate-public-profiles.js
 *   node scripts/migrate-public-profiles.js --apply
 */

'use strict';

const admin = require('firebase-admin');

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const APPLY = process.argv.includes('--apply');
const PAGE_SIZE = 400;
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
  const owners = Array.from(validUserIds).sort((a, b) => b.length - a.length);
  let lastDoc = null;
  let scanned = 0;
  let eligible = 0;
  let skipped = 0;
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
        // IDs legados usam o formato UID_ID. Escolhe o prefixo válido mais longo.
        ownerUid = owners.find(uid => doc.id.startsWith(uid + '_')) || '';
        if (!ownerUid) {
          skipped++;
          continue;
        }
      }

      eligible++;
      if (!source.ownerUid && APPLY) {
        batch.set(doc.ref, { ownerUid }, { merge: true });
        batchWrites++;
        if (batchWrites >= 450) {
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
  return { collection: collectionName, scanned, eligible, skipped };
}

async function main() {
  let lastDoc = null;
  let scanned = 0;
  let eligible = 0;
  let links = 0;
  let skipped = 0;
  const validUserIds = new Set();
  let batch = db.batch();
  let batchWrites = 0;

  console.log(APPLY
    ? 'MODO APPLY: serão gravados apenas os documentos derivados.'
    : 'MODO DRY-RUN: nenhuma gravação será realizada.');
  console.log('A coleção usuarios será somente lida e nunca será alterada.');

  while (true) {
    let query = db.collection('usuarios').orderBy(admin.firestore.FieldPath.documentId()).limit(PAGE_SIZE);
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

      const publicProfile = buildPublicProfile(uid, source);
      if (!publicProfile.nome && !publicProfile.nomeUsuario && !publicProfile.profileId) {
        skipped++;
        continue;
      }

      eligible++;
      if (typeof source.link === 'string' && source.link.trim()) links++;

      if (APPLY) {
        // Remove campos privados/legados que possam existir em perfis_publicos
        // de versões anteriores. O link social passa a viver em perfis_links.
        const publicUpdate = { ...publicProfile };
        [
          'email','status','pin','senha','password','link','idToken',
          'refreshToken','expiresAt','admin','isAdmin','role',
          'acessoExpiraEm','statusEm'
        ].forEach(function(field) {
          publicUpdate[field] = admin.firestore.FieldValue.delete();
        });
        batch.set(db.collection('perfis_publicos').doc(uid), publicUpdate, { merge: true });
        batchWrites++;

        if (batchWrites >= 450) {
          await batch.commit();
          batch = db.batch();
          batchWrites = 0;
        }

        if (typeof source.link === 'string' && source.link.trim()) {
          batch.set(db.collection('perfis_links').doc(uid), {
            uid,
            link: source.link.trim(),
            atualizadoEm: Date.now()
          }, { merge: true });
          batchWrites++;
        }

        if (batchWrites >= 450) {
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

  console.log('Resumo da migração:');
  console.log('Documentos de usuários examinados: ' + scanned);
  console.log('Perfis públicos elegíveis: ' + eligible);
  console.log('Links sociais separados: ' + links);
  console.log('Documentos ignorados: ' + skipped);
  console.log('Modo: ' + (APPLY ? 'APPLY' : 'DRY-RUN'));
  console.log('Nenhum documento da coleção usuarios foi apagado ou alterado.');

  const shows = await migrateOwnedCollection('shows_voc', validUserIds);
  const letras = await migrateOwnedCollection('letras_voc', validUserIds);
  [shows, letras].forEach(function(result) {
    console.log(result.collection + ' — examinados: ' + result.scanned
      + '; com proprietário identificado: ' + result.eligible
      + '; ignorados: ' + result.skipped);
  });

  if (!APPLY) {
    console.log('Para gravar após revisar o resumo, execute novamente com --apply.');
  }
}

main().catch(function(error) {
  console.error('Migração interrompida. Nenhuma exclusão foi executada.');
  console.error(error && error.message ? error.message : 'Erro desconhecido');
  process.exitCode = 1;
});
