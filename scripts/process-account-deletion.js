'use strict';

// Execução administrativa local para o plano Firebase Spark.
// Por padrão, apenas faz prévia. A exclusão exige --apply, UID confirmado e backup verificado.

const os = require('node:os');
const { applicationDefault, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { PAGE_SIZE, STAGES, RESERVED_UIDS, buildStageQuery, processDeletion } = require('../functions/deletion-service');

function argsOf(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--apply') out.apply = true;
    else if (token === '--backup-confirmed') out.backupConfirmed = true;
    else if (token === '--project' || token === '--uid' || token === '--confirm-uid') {
      const key = token.slice(2);
      if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error('Valor ausente para ' + token);
      out[key] = argv[++i];
    } else if (token === '--help' || token === '-h') out.help = true;
    else throw new Error('Argumento desconhecido: ' + token);
  }
  return out;
}

async function countStage(db, uid, stage) {
  const result = await buildStageQuery(db, uid, stage);
  const snap = result && typeof result.get === 'function' ? await result.get() : result;
  return snap && Array.isArray(snap.docs) ? snap.docs.length : 0;
}

async function main(argv = process.argv, dependencies = {}) {
  const args = argsOf(argv);
  const initialize = dependencies.initializeApp || initializeApp;
  const credential = dependencies.applicationDefault || applicationDefault;
  const authFactory = dependencies.getAuth || getAuth;
  const firestoreFactory = dependencies.getFirestore || getFirestore;
  const write = dependencies.stdout || (value => process.stdout.write(value));
  if (args.help) {
    process.stdout.write([
      'Uso:',
      '  node scripts/process-account-deletion.js --uid UID [--project map-music-eb8aa]',
      '  node scripts/process-account-deletion.js --uid UID --apply --confirm-uid UID --backup-confirmed [--project map-music-eb8aa]',
      '',
      'Sem --apply, o script apenas mostra uma prévia. Nunca executa exclusão por padrão.'
    ].join(os.EOL) + os.EOL);
    return;
  }

  const uid = args.uid;
  const projectId = args.project || 'map-music-eb8aa';
  if (!uid || !uid.trim() || uid.includes('/') || RESERVED_UIDS.has(uid)) {
    throw new Error('UID ausente, inválido ou reservado.');
  }
  if (args.apply && !args.backupConfirmed) {
    throw new Error('Antes de aplicar, confirme um backup verificado com --backup-confirmed.');
  }
  if (!args.apply && args.backupConfirmed) {
    throw new Error('--backup-confirmed só pode ser usado junto com --apply.');
  }
  if (args.apply && args['confirm-uid'] !== uid) {
    throw new Error('Para aplicar, informe --confirm-uid com o mesmo UID exato.');
  }
  if (!args.apply && args['confirm-uid']) {
    throw new Error('--confirm-uid só pode ser usado junto com --apply.');
  }

  const app = initialize({
    credential: credential(),
    projectId
  });
  const db = firestoreFactory(app);
  const auth = authFactory(app);
  const jobRef = db.collection('__accountDeletionJobs').doc('manual_' + uid);
  const existingJob = await jobRef.get();
  let target = null;
  try {
    target = await auth.getUser(uid);
  } catch (error) {
    if (!(error && error.code === 'auth/user-not-found' && existingJob.exists)) throw error;
  }

  if (target && target.customClaims && target.customClaims.admin === true) {
    throw new Error('Proteção: este script não remove contas com Custom Claim admin=true.');
  }
  if (!target && !existingJob.exists) throw new Error('Conta não encontrada no Firebase Authentication.');

  process.stdout.write('Projeto: ' + projectId + os.EOL);
  process.stdout.write('UID alvo: ' + uid + os.EOL);
  process.stdout.write('Modo: ' + (args.apply ? 'APLICAÇÃO AUTORIZADA' : 'PRÉVIA SOMENTE LEITURA') + os.EOL + os.EOL);

  if (!args.apply) {
    for (const stage of STAGES.filter(x => x !== 'auth')) {
      const count = await countStage(db, uid, stage);
      process.stdout.write(stage + ': ' + count + ' documento(s) na prévia (página de até ' + PAGE_SIZE + '; pode haver mais)' + os.EOL);
    }
    process.stdout.write(os.EOL + 'Nenhum dado foi alterado. Para executar após backup verificado, use --apply --confirm-uid ' + uid + ' --backup-confirmed' + os.EOL);
    return;
  }

  let result = { complete: false };
  let iterations = 0;
  while (!result.complete) {
    if (++iterations > 10000) throw new Error('Limite de segurança atingido; job permanece retomável.');
    result = await processDeletion({
      db,
      auth,
      uid,
      jobRef,
      actorUid: 'manual-cli'
    });
    process.stdout.write('Etapa: ' + (result.stage || 'auth') +
      ' | removidos nesta página: ' + (result.deleted || 0) +
      ' | concluído: ' + (result.complete ? 'sim' : 'não') + os.EOL);
  }
  process.stdout.write(os.EOL + 'Exclusão concluída. Total registrado: ' + (result.deletedCount || 0) + os.EOL);
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write('ERRO: ' + (error && error.message ? error.message : String(error)) + os.EOL);
    process.exitCode = 1;
  });
}

module.exports = { argsOf, countStage, main };
