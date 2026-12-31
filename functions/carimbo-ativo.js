'use strict';

// Carimbo automático de conta ativa (custom claim `ativo`).
//
// ATENÇÃO: Cloud Functions não executam no plano Spark. Este arquivo fica
// pronto para o dia em que as Functions forem implantadas (exige Blaze);
// até lá, quem carimba é o administrador com
// scripts/carimbar-contas-ativas.js. Nada aqui é implantado automaticamente
// pelo deploy de hosting.
//
// Quando implantado, todo status gravado em usuarios/{uid} espelha no
// carimbo: ativou pela chave -> ativo=true; bloqueou/baniu/voltou a
// pendente -> ativo=false. A claim `admin` nunca é removida.

const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { getAuth } = require('firebase-admin/auth');

function decidirCarimbo(status, claimsAtuais) {
  const atuais = claimsAtuais && typeof claimsAtuais === 'object' ? claimsAtuais : {};
  const ativo = status === 'ativo' || atuais.admin === true;
  return {
    ativo: ativo,
    claims: Object.assign({}, atuais, { ativo: ativo }),
    mudou: atuais.ativo !== ativo
  };
}

const carimbarContaAtiva = onDocumentWritten(
  { document: 'usuarios/{uid}', region: 'southamerica-east1' },
  async (event) => {
    const uid = event.params.uid;
    const depois = event.data && event.data.after;
    const status = depois && depois.exists
      ? ((depois.data() || {}).status || 'pendente')
      : 'pendente';
    const auth = getAuth();
    let user;
    try {
      user = await auth.getUser(uid);
    } catch (error) {
      if (error && error.code === 'auth/user-not-found') return;
      throw error;
    }
    const decisao = decidirCarimbo(status, user.customClaims || {});
    if (decisao.mudou) {
      await auth.setCustomUserClaims(uid, decisao.claims);
    }
  }
);

module.exports = { carimbarContaAtiva, decidirCarimbo };
