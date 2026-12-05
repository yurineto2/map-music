'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { processDeletion, RESERVED_UIDS } = require('./deletion-service');

initializeApp();
const db = getFirestore();
const auth = getAuth();
const JOBS = '__accountDeletionJobs';
const RECENT_AUTH_SECONDS = 5 * 60;

function requireAuthenticated(request) {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'Faça login novamente para continuar.');
  }
  return request.auth;
}

function requireRecentAuthentication(authContext) {
  const authTime = Number(authContext.token.auth_time || 0);
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!authTime || nowSeconds - authTime > RECENT_AUTH_SECONDS || authTime > nowSeconds + 60) {
    throw new HttpsError(
      'failed-precondition',
      'Sua sessão precisa ser confirmada novamente antes de excluir a conta.'
    );
  }
}

async function runDeletion(uid, actorUid, mode) {
  if (typeof uid !== 'string' || !uid.trim() || uid.includes('/') || RESERVED_UIDS.has(uid)) {
    throw new HttpsError('invalid-argument', 'Conta de destino inválida ou protegida.');
  }
  const jobId = mode + '_' + uid;
  const jobRef = db.collection(JOBS).doc(jobId);
  try {
    return await processDeletion({ db, auth, uid, jobRef, actorUid });
  } catch (error) {
    console.error('Account deletion stage failed', {
      uid, mode, message: error && error.message ? error.message : String(error)
    });
    if (error instanceof HttpsError) throw error;
    throw new HttpsError(
      'internal',
      'A exclusão ficou pendente. Entre novamente e tente continuar; os passos concluídos não serão repetidos.'
    );
  }
}

exports.deleteMyAccount = onCall(
  { region: 'southamerica-east1', timeoutSeconds: 540, memory: '512MiB' },
  async (request) => {
    const caller = requireAuthenticated(request);
    requireRecentAuthentication(caller);
    const result = await runDeletion(caller.uid, caller.uid, 'self');
    return { ...result, status: result.complete ? 'complete' : 'in_progress' };
  }
);

exports.adminDeleteAccount = onCall(
  { region: 'southamerica-east1', timeoutSeconds: 540, memory: '512MiB' },
  async (request) => {
    const caller = requireAuthenticated(request);
    if (caller.token.admin !== true) {
      throw new HttpsError('permission-denied', 'Permissão administrativa não confirmada.');
    }
    const targetUid = request.data && request.data.targetUid;
    if (targetUid === caller.uid) {
      throw new HttpsError('failed-precondition', 'Use a exclusão da própria conta para este usuário.');
    }
    const result = await runDeletion(targetUid, caller.uid, 'admin');
    return { ...result, status: result.complete ? 'complete' : 'in_progress' };
  }
);
