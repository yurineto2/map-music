#!/usr/bin/env node
'use strict';

// Ativa uma conta SOMENTE nos emuladores locais. Não aceita endpoint remoto.
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const PROJECT_ID = 'map-music-eb8aa';
const uid = process.argv[2];
const makeAdmin = process.argv.includes('--admin');

if (!uid || uid.includes('/')) {
  console.error('Uso: node scripts/activate-emulator-user.js <UID> [--admin]');
  process.exit(2);
}

// Endpoints fixos em loopback: este script nunca alcança produção.
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
const app = initializeApp({ projectId: PROJECT_ID });
const auth = getAuth(app);
const db = getFirestore(app);

(async () => {
  try {
    const user = await auth.getUser(uid);
    if (user.disabled) throw new Error('A conta de teste está desabilitada.');
    if (makeAdmin) {
      const claims = Object.assign({}, user.customClaims || {}, { admin: true });
      await auth.setCustomUserClaims(uid, claims);
    }
    await db.collection('usuarios').doc(uid).set({
      uid,
      status: 'ativo',
      atualizadoEm: Date.now(),
      acessoExpiraEm: FieldValue.delete()
    }, { merge: true });
    console.log(makeAdmin
      ? 'Conta de teste ativada com custom claim admin=true no emulador local.'
      : 'Conta de teste ativada no emulador local.');
    console.log('Saia e entre novamente no app local para renovar o ID Token.');
  } catch (error) {
    console.error('Falha ao ativar conta no emulador:', error.message);
    process.exitCode = 1;
  } finally {
    await app.delete();
  }
})();
