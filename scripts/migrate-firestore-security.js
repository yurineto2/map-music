#!/usr/bin/env node
'use strict';

// Migração idempotente. Por padrão apenas simula; use --apply após backup verificado.
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const PROJECT_ID = 'map-music-eb8aa';
const apply = process.argv.includes('--apply');
const confirmedProject = process.argv.includes('--confirm-project=' + PROJECT_ID);
if (apply && !confirmedProject) {
  console.error('Para gravar, confirme explicitamente o projeto com --confirm-project=' + PROJECT_ID);
  process.exit(2);
}
if (apply && !process.argv.includes('--backup-verified')) {
  console.error('Antes de gravar, faça backup e confirme com --backup-verified.');
  process.exit(2);
}
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('Defina GOOGLE_APPLICATION_CREDENTIALS para uma service account protegida.');
  process.exit(2);
}
const app = initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
const db = getFirestore(app);
const PUBLIC_FIELDS = [
  'nome','nomeUsuario','nomeLower','instrumento','foto',
  'fotoUrl','fotoPerfil','fotoOffX','fotoOffY','fotoZoom','fotoPosX','fotoPosY',
  'bannerFoto','bannerUrl','banner','bannerPosX','bannerPosY','bannerZoom','bannerOffX','bannerOffY',
  'profileId','atualizadoEm'
];

function projectPublicProfile(uid, data) {
  const out = { uid };
  for (const field of PUBLIC_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(data, field)) out[field] = data[field];
  }
  if (!out.nomeLower) out.nomeLower = String(out.nomeUsuario || out.nome || '').toLowerCase();
  if (!out.atualizadoEm) out.atualizadoEm = Date.now();
  return out;
}

function ownerFromDocumentId(id, uids) {
  const matches = uids.filter(uid => id.startsWith(uid + '_'));
  matches.sort((a, b) => b.length - a.length);
  return matches[0] || null;
}

async function run() {
  const usersSnap = await db.collection('usuarios').get();
  const users = usersSnap.docs.filter(d => d.id !== 'admin' && d.id !== 'admin_local');
  const uids = users.map(d => d.id);

  let publicProfilesCreated = 0;
  let vocalDocsTagged = 0;
  let vocalDocsSkipped = 0;
  let socialLinksToMigrate = 0;
  let legacyUsersMarkedPending = 0;
  let conflicts = 0;
  const skippedVocalDocumentIds = [];
  const ownershipConflictIds = [];
  const writes = [];

  for (const userDoc of users) {
    const data = userDoc.data() || {};
    if (!data.status) {
      legacyUsersMarkedPending++;
      writes.push({
        type: 'user-status',
        ref: userDoc.ref,
        data: { status: 'pendente' },
        merge: true
      });
    }
    const publicData = projectPublicProfile(userDoc.id, data);
    const publicRef = db.collection('perfis_publicos').doc(userDoc.id);
    const existing = await publicRef.get();
    if (!existing.exists) publicProfilesCreated++;
    writes.push({ type: 'profile', ref: publicRef, data: publicData, merge: false });
    if (typeof data.link === 'string' && data.link.trim()) {
      const linkRef = db.collection('links_perfil').doc(userDoc.id);
      socialLinksToMigrate++;
      writes.push({
        type: 'social-link',
        ref: linkRef,
        data: {
          uid: userDoc.id,
          link: /^https?:\/\//i.test(data.link.trim())
            ? data.link.trim()
            : 'https://' + data.link.trim()
        },
        merge: false
      });
    }
  }

  for (const collectionName of ['shows_voc', 'letras_voc']) {
    const snap = await db.collection(collectionName).get();
    for (const doc of snap.docs) {
      const data = doc.data() || {};
      const ownerUid = ownerFromDocumentId(doc.id, uids);
      if (!ownerUid) {
        vocalDocsSkipped++;
        skippedVocalDocumentIds.push(collectionName + '/' + doc.id);
        continue;
      }
      if (data.ownerUid && data.ownerUid !== ownerUid) {
        conflicts++;
        ownershipConflictIds.push(collectionName + '/' + doc.id);
        continue;
      }
      if (!data.ownerUid) {
        vocalDocsTagged++;
        writes.push({
          type: collectionName,
          ref: doc.ref,
          data: { ownerUid },
          merge: true
        });
      }
    }
  }

  console.log(JSON.stringify({
    mode: apply ? 'APPLY' : 'DRY_RUN',
    privateUsersRead: users.length,
    publicProfilesToCreateOrRefresh: publicProfilesCreated,
    vocalDocumentsToTag: vocalDocsTagged,
    vocalDocumentsSkippedWithoutMatchingUidPrefix: vocalDocsSkipped,
    socialLinksToMigrate,
    legacyUsersMarkedPending,
    ownershipConflicts: conflicts,
    ownershipConflictIds: ownershipConflictIds.slice(0, 50),
    skippedVocalDocumentIds: skippedVocalDocumentIds.slice(0, 50),
    writesPlanned: writes.length
  }, null, 2));

  if (conflicts) {
    throw new Error('Há conflitos de ownerUid. Nenhuma gravação foi realizada.');
  }
  if (apply && vocalDocsSkipped) {
    throw new Error('Há documentos vocais sem UID identificável. Resolva os IDs listados no modo simulação antes de aplicar; nenhuma gravação foi realizada.');
  }
  if (!apply) {
    console.log('Simulação concluída. Nenhum documento foi alterado. Revise os números e faça backup antes de usar --apply.');
    return;
  }

  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const item of writes.slice(i, i + 400)) {
      batch.set(item.ref, item.data, { merge: item.merge });
    }
    await batch.commit();
  }
  console.log('Migração concluída. Documentos públicos e ownerUid foram atualizados.');
}

run()
  .catch(error => {
    console.error('Migração interrompida:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await app.delete();
  });
