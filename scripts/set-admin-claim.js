#!/usr/bin/env node
'use strict';

// Execute somente em ambiente confiável com credencial de serviço.
// Nunca incluir o JSON da service account no repositório.
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

const EXPECTED_EMAIL = 'jurandir.cp2@gmail.com';
const PROJECT_ID = 'map-music-eb8aa';
const uid = process.argv[2];
const confirmedProject = process.argv.includes('--confirm-project=' + PROJECT_ID);
if (!confirmedProject) {
  console.error('Confirme o projeto de destino com --confirm-project=' + PROJECT_ID);
  process.exit(2);
}

if (!uid || uid.includes('/')) {
  console.error('Uso: node scripts/set-admin-claim.js <FIREBASE_AUTH_UID> --confirm-project=map-music-eb8aa');
  process.exit(2);
}
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('Defina GOOGLE_APPLICATION_CREDENTIALS para o arquivo seguro da service account.');
  process.exit(2);
}

const app = initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
const auth = getAuth(app);

(async () => {
  try {
    const user = await auth.getUser(uid);
    if (!user.email || user.email.toLowerCase() !== EXPECTED_EMAIL) {
      throw new Error('O UID informado não pertence ao e-mail administrativo autorizado.');
    }
    if (user.disabled) throw new Error('A conta administrativa está desabilitada.');
    if (!user.emailVerified) throw new Error('Verifique o e-mail administrativo antes de conceder a custom claim.');
    const claims = Object.assign({}, user.customClaims || {}, { admin: true });
    await auth.setCustomUserClaims(uid, claims);
    console.log('Custom claim admin=true atribuída ao UID verificado.');
    console.log('O usuário deve renovar a sessão para receber o novo ID Token.');
  } catch (error) {
    console.error('Falha ao atribuir custom claim:', error.message);
    process.exitCode = 1;
  } finally {
    await app.delete();
  }
})();
