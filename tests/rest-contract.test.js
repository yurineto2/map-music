'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('mensagens do chat não enviam foto acima do limite aceito pelas regras', () => {
  assert.match(source, /foto\.length <= 30000/);
});

test('estatísticas REST usam somente os quatro campos autorizados pelas regras', () => {
  assert.match(source, /const permitidos = \['totalMusicas','totalEventos','bpmMedio','ultimaMusica'\]/);
  assert.doesNotMatch(source, /estatisticas\/' \+ uid, \{ \.\.\.dados, uid \}/);
});

test('presença e perfil público normalizam nome, instrumento e profileId', () => {
  assert.match(source, /const nomeSeguro = String\(nome \|\| ''\)\.trim\(\)\.slice\(0, 80\)/);
  assert.match(source, /const instrumentoSeguro = window\._instrumentoNome\(instrumento\);/);
  assert.match(source, /const idSeguro = String\(profileId\)\.slice\(0, 8\)/);
});

test('mensagem de erro 403 nunca recomenda liberar leitura e gravação globalmente', () => {
  assert.doesNotMatch(source, /allow read, write: if true/);
  // Sem toast genérico mandando mexer nas regras: erro real fica registrado
  // para diagnóstico/backoff, sem assustar na tela de acesso.
  assert.doesNotMatch(source, /Firestore bloqueado \(403\)\. Verifique as Regras/);
  assert.match(source, /window\._ultimoErroFirestore/);
});

test('leituras públicas sem autenticação são limitadas a links por slug e reserva direta de username', () => {
  const anonymousReads = source.match(/_get\(['"](?:musicas_publicas|setlists_publicos)\//g) || [];
  const anonymousOptions = source.split(String.fromCharCode(10)).filter(line => !line.trim().startsWith('//') && line.includes('auth: false'));
  const directPublicReads = source.match(/_ftFirestore\(_url\('nomes_usuarios\//g) || [];
  assert.equal(anonymousReads.length, 2);
  assert.equal(anonymousOptions.length, 2);
  assert.equal(directPublicReads.length, 1);
  assert.match(source, /_ftFirestore\(_url\('nomes_usuarios\/' \+ encodeURIComponent\(t\)\), \{ method: 'GET' \}, false\)/);
  assert.match(source, /_get\('musicas_publicas\/' \+ slug, \{ auth: false \}\)/);
  assert.match(source, /_get\('setlists_publicos\/' \+ slug, \{ auth: false \}\)/);
});

test('wrapper REST exige token por padrão e envia Firebase ID Token', () => {
  assert.match(source, /const usarAuth = auth !== false/);
  assert.match(source, /headers\.Authorization = 'Bearer ' \+ token/);
  assert.match(source, /_sessionObterToken\(\)/);
});


test('sessão Firebase persiste o refresh token no IndexedDB e não o ID token', () => {
  assert.match(source, /indexedDB\.open\(_AUTH_DB_NAME, 1\)/);
  assert.match(source, /const persistente = \{ uid: _authSession\.uid, refreshToken: _authSession\.refreshToken, savedAt: Date\.now\(\) \}/);
  assert.doesNotMatch(source, /const persistente = \{[^}]*idToken/);
});

test('restauração da sessão renova o token antes de liberar o aplicativo', () => {
  assert.match(source, /let dados = await _authDbGet\(\)/);
  assert.match(source, /await _sessionRenovar\(\)/);
  assert.match(source, /_sessaoValida = !!\(window\._fb && await window\._fb\.sessaoRestaurar\(\)\)/);
});

test('login e cadastro aguardam a gravação da sessão persistente', () => {
  assert.match(source, /await _sessionIniciar\(d\)/);
  assert.match(source, /async registarComEmail\(email, senha\)/);
  assert.match(source, /async loginComEmail\(email, senha\)/);
});

test('acesso ativado ignora campos legados de expiração e exige status explícito', () => {
  assert.match(source, /function _statusAcessoEfetivo\(perfil\)/);
  assert.match(source, /return perfil && typeof perfil\.status === 'string' \? perfil\.status : 'pendente'/);
  assert.doesNotMatch(source, /function _acessoExpirado\(perfil\)/);
  assert.doesNotMatch(source, /acessoExpiraEm/);
  assert.match(source, /const statusConta = ehAdminSessao \? 'ativo' : _statusAcessoEfetivo\(perfil\)/);
  assert.match(source, /var st = adminPin \? 'ativo' : _statusAcessoEfetivo\(perfilAtual\)/);
  assert.match(source, /var st2 = adminBoot \? 'ativo' : _statusAcessoEfetivo\(pf2\)/);
  assert.doesNotMatch(source, /admSetStatus\((?:uid|uid2),\s*'ativo'\)[\s\S]{0,80}pendente/);
});

test('painel administrativo classifica perfil sem status explícito como pendente', () => {
  assert.match(source, /_admCache = \(pagina\.usuarios \|\| \[\]\)\.map/);
  assert.match(source, /Object\.assign\(\{\}, u, \{ status: _admStatusEfetivo\(u\) \}\)/);
  assert.match(source, /function _admStatusEfetivo\(u\) \{[\s\S]*?'pendente'/);
});

test('monitor de status bloqueia a interface se não consegue confirmar o perfil ou status', () => {
  const start = source.indexOf('_initStatusWatch() {');
  const end = source.indexOf('function abrirModalPerfil()', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const monitor = source.slice(start, end);
  assert.match(monitor, /if \(!pf && !carimboWatch0\.ativo\)/);
  assert.match(monitor, /if \(!window\._fb\) throw new Error/);
  assert.match(monitor, /if \(st !== 'ativo'\) throw new Error/);
  assert.match(monitor, /catch\(e\) \{[\s\S]*?_mostrarTelaFalhaAcesso/);
  assert.doesNotMatch(monitor, /if \(!pf\) return/);
});


test('painel administrativo oferece banimento seguro e nenhuma remoção falsa', () => {
  assert.match(source, /id="adm-btn-banir" data-adm-action="alternar-banimento"/);
  assert.match(source, /forte: 'BANIR'/);
  assert.doesNotMatch(source, /id="adm-btn-remover"/);
  assert.doesNotMatch(source, /id="adm-btn-reativar-email"/);
  assert.match(source, /admGerarChave\(u\.uid\)/);
  assert.match(source, /alternar-bloqueio/);
  assert.match(source, /Enviar mensagem individualmente|adm-btn-mensagem/);
});

test('painel administrativo gera chave individual e restaura acesso revogado sem emitir outra chave', () => {
  assert.match(source, /admGerarChave\(u\.uid\)/);
  assert.match(source, /status === 'bloqueado' \? 'desbloquear' : 'bloquear'/);
  assert.match(source, /Nenhuma nova chave será criada/);
  assert.doesNotMatch(source, /admSetAcesso\(u\.uid, 'ativo', _35dias\)/);
});

test('método administrativo não ativa pendentes e restaura bloqueado/banido com saída', () => {
  const start = source.indexOf('async admSetStatus(uid, status)');
  const end = source.indexOf('async admRevogarChave(uid)', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const method = source.slice(start, end);
  assert.match(method, /\['ativo', 'pendente', 'bloqueado', 'banido'\]/);
  assert.match(method, /status === 'bloqueado' && atual === 'ativo'/);
  assert.match(method, /perfil\.chaveResgatadaId/);
  assert.match(method, /status === 'pendente' && \(atual === 'bloqueado' \|\| atual === 'banido'\) && !tinhaAcesso/);
});


test('logout preserves local data when cloud backup cannot be confirmed', () => {
  const start = source.indexOf('async function _executarSaida()');
  const end = source.indexOf('function _voltarAoCadastro()', start);
  assert.notEqual(start, -1);
  const logout = source.slice(start, end);
  assert.match(logout, /await window\._fb\.salvarBackupCompleto\(uid, musicasLocais, eventosLocais\)/);
  assert.match(logout, /if \(backupOk !== true\) \{[\s\S]*?return;/);
  assert.ok(logout.indexOf('if (backupOk !== true)') < logout.indexOf("'map_perfil_v1'"));
});

test('logout confirms backup and finishes room operations before clearing the session', () => {
  const start = source.indexOf('async function _executarSaida()');
  const end = source.indexOf('function _voltarAoCadastro()', start);
  const logout = source.slice(start, end);
  assert.match(logout, /await window\._fb\.marcarOffline\(uid\)/);
  assert.match(logout, /desconectar\(\);/);
  assert.ok(logout.indexOf('sessaoEncerrar') > logout.indexOf('salvarBackupCompleto'));
});

test('profile save awaits cloud synchronization and does not claim success on failure', () => {
  const start = source.indexOf('async function salvarPerfil()');
  const end = source.indexOf('// ── Banner foto', start);
  assert.notEqual(start, -1);
  const save = source.slice(start, end);
  assert.match(save, /await window\._fb\.salvarPerfilCompleto\(uid, fbData\)/);
  assert.match(save, /if \(sincronizado !== true\)/);
  assert.match(save, /Perfil salvo neste aparelho, mas não foi sincronizado/);
  assert.match(save, /finally/);
});


test('modal layer manager raises a newly opened dialog above visible fixed panels', () => {
  assert.match(source, /function _mapElevarCamada\(elemento\)/);
  assert.match(source, /document\.querySelectorAll\('body \*'\)/);
  assert.match(source, /maiorZ \+ 10/);
  assert.match(source, /_mapElevarCamada\(overlay\)/);
});

test('profile-related dialogs use the shared layer manager when opened', () => {
  const requiredCalls = [
    "_mapElevarCamada(document.getElementById('modal-perfil'))",
    '_mapElevarCamada(modal)'
  ];
  for (const call of requiredCalls) assert.ok(source.includes(call), call);
  assert.match(source, /'z-index:2147483000'/);
});

test('logout confirmation is dynamically elevated above the profile panel', () => {
  const start = source.indexOf('async function sairDaConta()');
  const end = source.indexOf('async function _executarSaida()', start);
  const logout = source.slice(start, end);
  assert.notEqual(start, -1);
  assert.match(logout, /_mapElevarCamada\(overlay\)/);
  assert.ok(logout.indexOf('document.body.appendChild(overlay)') < logout.indexOf('_mapElevarCamada(overlay)'));
});


test('disponibilidade de username consulta somente o documento público de reserva', () => {
  const start = source.indexOf('async verificarNomeDisponivel(nomeUsuario)');
  const end = source.indexOf('async reservarNomeUsuario', start);
  const fn = source.slice(start, end);
  assert.match(fn, /nomes_usuarios\/' \+ encodeURIComponent\(t\)/);
  assert.match(fn, /_ftFirestore\(_url\([\s\S]*?\), \{ method: 'GET' \}, false\)/);
  assert.match(fn, /r\.status === 404/);
  assert.doesNotMatch(fn, /_query\('perfis_publicos'/);
});

test('reserva de username usa somente documento individual e criação exclusiva', () => {
  const start = source.indexOf('async reservarNomeUsuario(nomeUsuario, uid)');
  const end = source.indexOf('async excluirContaRecemCriada', start);
  const fn = source.slice(start, end);
  assert.doesNotMatch(fn, /_query\('perfis_publicos'/);
  assert.match(fn, /nomes_usuarios\/.*encodeURIComponent\(t\)/);
  assert.match(fn, /currentDocument: \{ exists: false \}/);
  assert.match(fn, /t === 'admin'/);
  assert.match(fn, /code: 'TAKEN'/);
  assert.match(fn, /code: 'PERMISSION'/);
  assert.match(fn, /code: 'NETWORK'/);
});

test('cadastro reserva o username após autenticar e antes de gravar o perfil local', () => {
  const start = source.indexOf('async function terminarOnboarding()');
  const end = source.indexOf('// ── PIN lock screen', start);
  const fn = source.slice(start, end);
  assert.ok(fn.indexOf('registarComEmail') < fn.indexOf('reservarNomeUsuario'));
  assert.ok(fn.indexOf('reservarNomeUsuario') < fn.indexOf("_lsSet('map_perfil_v1'"));
  assert.match(fn, /excluirContaRecemCriada/);
});

test('rules limit username registry to direct public get and authenticated immutable create', () => {
  const rules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.draft'), 'utf8');
  const start = rules.indexOf('match /nomes_usuarios/{nomeId}');
  const end = rules.indexOf('match /perfis_publicos/{uid}', start);
  const block = rules.slice(start, end);
  assert.match(block, /allow get: if nomeId\.size\(\) >= 2 && nomeId\.size\(\) <= 24/);
  assert.match(block, /allow list: if false/);
  assert.match(block, /allow create: if nomeId\.size\(\) >= 2 && nomeId\.size\(\) <= 24/);
  assert.match(block, /admin\(\) \|\| \(signedIn\(\) && request\.resource\.data\.uid == request\.auth\.uid\)/);
  assert.match(block, /allow update, delete: if false/);
});

test('migração de usernames antigos exige admin, valida duplicidades e cria reservas imutáveis', () => {
  const start = source.indexOf('async migrarNomesUsuariosLegados(limite)');
  const end = source.indexOf('async excluirContaRecemCriada()', start);
  assert.notEqual(start, -1);
  const fn = source.slice(start, end);
  assert.match(fn, /_sessionEhAdmin\(\)/);
  assert.match(fn, /this\.listarTodosUsuarios\(limite \|\| 200, true\)/);
  assert.match(fn, /user\.nomeUsuario/);
  assert.match(fn, /DUPLICATE_LEGACY/);
  assert.match(fn, /RESERVATION_OWNER_MISMATCH/);
  assert.match(fn, /currentDocument: \{ exists: false \}/);
  assert.match(fn, /LIMIT_REACHED/);
  assert.doesNotMatch(fn, /method: 'DELETE'/);
});

test('painel administrativo exige confirmação manual antes de proteger usernames legados', () => {
  assert.match(source, /id="adm-migrate-usernames-btn" onclick="admMigrarNomesLegados\(\)"/);
  const start = source.indexOf('async function admMigrarNomesLegados()');
  const end = source.indexOf('async function admCarregar()', start);
  const fn = source.slice(start, end);
  assert.match(fn, /_adminAutorizado\(\)/);
  assert.match(fn, /_modalConfirmar\('Proteger nomes de usuário\?/);
  assert.match(fn, /migrarNomesUsuariosLegados\(200\)/);
});

test('wrapper de transporte autentica todas as chamadas REST de documentos do Firestore', () => {
  assert.match(source, /function _ftRaw\(url, opts\)/);
  assert.match(source, /async function _ft\(url, opts\)/);
  assert.match(source, /isFirestoreDocuments/);
  assert.match(source, /var token;[\s\S]*?_sessionObterToken\(\)/);
  assert.match(source, /Authorization: 'Bearer ' \+ idToken/);
  assert.match(source, /resposta\.status === 401[\s\S]*?_sessionRenovar\(\)/);
});
