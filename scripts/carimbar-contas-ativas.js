'use strict';

// Carimbo de conta ativa (custom claim `ativo`) — execução administrativa
// local para o plano Firebase Spark, que não executa Cloud Functions.
//
// O carimbo permite ao app reconhecer uma conta ativa já no login, sem ler
// o perfil no Firestore — ou seja, a pessoa entra mesmo com a cota diária
// do Firestore esgotada. Só o servidor/administrador grava custom claims;
// o usuário não consegue falsificar o carimbo.
//
// Por padrão, apenas prévia (não altera nada). Aplicar exige --apply e a
// confirmação exata do alvo. Autenticação por Application Default
// Credentials (ADC), sem chave JSON — ver scripts/CARIMBO_ATIVO_SPARK.md.
// Nunca coloque chave privada neste repositório nem no chat.

const os = require('node:os');

// Decisão pura, testável sem Firebase: o carimbo espelha o status do
// perfil. Admin é sempre ativo e nunca perde a claim `admin`.
function decidirCarimbo(status, claimsAtuais) {
  const atuais = claimsAtuais && typeof claimsAtuais === 'object' ? claimsAtuais : {};
  const ativo = status === 'ativo' || atuais.admin === true;
  const novas = Object.assign({}, atuais, { ativo: ativo });
  const mudou = atuais.ativo !== ativo;
  return { ativo: ativo, claims: novas, mudou: mudou };
}

function argsOf(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--apply') out.apply = true;
    else if (token === '--todas') out.todas = true;
    else if (token === '--project' || token === '--uid' || token === '--email' ||
             token === '--confirmar') {
      const key = token.slice(2);
      if (!argv[i + 1] || argv[i + 1].startsWith('--')) {
        throw new Error('Valor ausente para ' + token);
      }
      out[key] = argv[++i];
    } else if (token === '--help' || token === '-h') out.help = true;
    else throw new Error('Argumento desconhecido: ' + token);
  }
  return out;
}

function validarArgs(args) {
  const alvos = [args.uid, args.email, args.todas].filter(Boolean).length;
  if (alvos !== 1) {
    throw new Error('Informe exatamente um alvo: --uid UID, --email EMAIL ou --todas.');
  }
  if (args.uid && (args.uid.includes('/') || !args.uid.trim())) {
    throw new Error('UID inválido.');
  }
  const esperado = args.todas ? 'TODAS' : (args.uid || args.email);
  if (args.apply && args.confirmar !== esperado) {
    throw new Error('Para aplicar, informe --confirmar ' + esperado + ' (exatamente o alvo).');
  }
  if (!args.apply && args.confirmar) {
    throw new Error('--confirmar só pode ser usado junto com --apply.');
  }
  return esperado;
}

async function coletarAlvos(db, auth, args) {
  if (args.todas) {
    const snap = await db.collection('usuarios').get();
    return snap.docs.map(doc => ({
      uid: doc.id,
      status: (doc.data() || {}).status || 'pendente'
    }));
  }
  let uid = args.uid;
  if (!uid) {
    const user = await auth.getUserByEmail(args.email);
    uid = user.uid;
  }
  const doc = await db.collection('usuarios').doc(uid).get();
  if (!doc.exists) {
    throw new Error('Perfil usuarios/' + uid + ' não encontrado. ' +
      'Sem perfil no Firestore não há status para carimbar.');
  }
  return [{ uid: uid, status: (doc.data() || {}).status || 'pendente' }];
}

async function main(argv = process.argv, dependencies = {}) {
  const args = argsOf(argv);
  const write = dependencies.stdout || (value => process.stdout.write(value));
  if (args.help) {
    write([
      'Uso:',
      '  node scripts/carimbar-contas-ativas.js --todas',
      '  node scripts/carimbar-contas-ativas.js --todas --apply --confirmar TODAS',
      '  node scripts/carimbar-contas-ativas.js --email pessoa@exemplo.com',
      '  node scripts/carimbar-contas-ativas.js --email pessoa@exemplo.com --apply --confirmar pessoa@exemplo.com',
      '  node scripts/carimbar-contas-ativas.js --uid UID --apply --confirmar UID',
      '',
      'Sem --apply, apenas prévia: mostra quem seria carimbado/descarimbado.',
      'O carimbo espelha usuarios/{uid}.status: ativo carimba, outro status remove.',
      'Depois de carimbar, a pessoa precisa sair e entrar de novo (ou aguardar',
      'a renovação do token, até 1h) para o app enxergar o carimbo.'
    ].join(os.EOL) + os.EOL);
    return;
  }
  validarArgs(args);
  const projectId = args.project || 'map-music-eb8aa';

  // Require preguiçoso: os testes da decisão pura não precisam do SDK.
  const initialize = dependencies.initializeApp ||
    require('firebase-admin/app').initializeApp;
  const credential = dependencies.applicationDefault ||
    require('firebase-admin/app').applicationDefault;
  const authFactory = dependencies.getAuth || require('firebase-admin/auth').getAuth;
  const firestoreFactory = dependencies.getFirestore ||
    require('firebase-admin/firestore').getFirestore;

  const app = initialize({ credential: credential(), projectId: projectId });
  const db = firestoreFactory(app);
  const auth = authFactory(app);

  write('Projeto: ' + projectId + os.EOL);
  write('Modo: ' + (args.apply ? 'APLICAÇÃO AUTORIZADA' : 'PRÉVIA SOMENTE LEITURA') + os.EOL + os.EOL);

  const alvos = await coletarAlvos(db, auth, args);
  let alterados = 0;
  for (const alvo of alvos) {
    let user;
    try {
      user = await auth.getUser(alvo.uid);
    } catch (error) {
      write(alvo.uid + ' | status=' + alvo.status +
        ' | SEM conta no Authentication (ignorado)' + os.EOL);
      continue;
    }
    const decisao = decidirCarimbo(alvo.status, user.customClaims || {});
    const rotulo = (user.email || alvo.uid) + ' | status=' + alvo.status +
      ' | carimbo ativo: ' + (decisao.ativo ? 'SIM' : 'NÃO') +
      (decisao.mudou ? ' | ' + (args.apply ? 'aplicando' : 'mudaria') : ' | já estava certo');
    write(rotulo + os.EOL);
    if (decisao.mudou && args.apply) {
      await auth.setCustomUserClaims(alvo.uid, decisao.claims);
      alterados++;
    }
  }

  write(os.EOL + (args.apply
    ? 'Carimbos atualizados: ' + alterados + '. Peça para cada pessoa sair e entrar de novo para o app enxergar o carimbo.'
    : 'Nenhum dado foi alterado. Para aplicar, repita com --apply --confirmar <alvo>.') + os.EOL);
}

if (require.main === module) {
  main().catch(error => {
    console.error('Erro: ' + (error && error.message ? error.message : error));
    process.exitCode = 1;
  });
}

module.exports = { decidirCarimbo, argsOf, validarArgs };
