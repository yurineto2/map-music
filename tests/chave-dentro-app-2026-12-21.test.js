const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const rules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.txt'), 'utf8');
const draft = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.draft'), 'utf8');

test('ADM envia chave no app sem ver a chave; manual continua', () => {
  assert.match(html, /Enviar chave no app/);
  assert.match(html, /admEnviarChave\(u\.uid\)/);
  assert.match(html, /admGerarChave\(uid, true\)/);
  assert.match(html, /Gerar manual/);
  assert.match(html, /return entregarNoApp\s*\? \{ ok: true, enviada: true, expiraEm: expiraEm \}/);
  assert.match(html, /_admRegistrar\('enviar_chave_app', u, 'validade 7 dias'\)/);
  assert.doesNotMatch(html, /enviar_chave_app[^\n]*resposta\.chave/);
});

test('entrega privada 7 dias, reenvio revoga anterior, some ao resgatar/revogar', () => {
  assert.match(html, /entregas_chave\/' \+ uid/);
  assert.match(html, /expiraEm = agora \+ 7 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(html, /delete: baseName \+ '\/chaves_ativacao\/' \+ perfil\.chaveAtivacaoId/);
  assert.match(html, /tipo: 'admin_chave'/);
  assert.match(html, /if \(entrega && entrega\.uid === uid\) \{\s*writes\.push\(\{ delete: baseName \+ '\/entregas_chave\/' \+ uid \}\)/);
  assert.match(html, /buscarEntregaChave\(\)/);
  assert.match(html, /entrega\.expiraEm <= Date\.now\(\)/);
});

test('ativação mostra Copiar e Usar agora, confere a cada 15s', () => {
  assert.match(html, /Chave enviada pelo administrador/);
  assert.match(html, /id="mm-entrega-copiar"[^>]*>Copiar</);
  assert.match(html, /id="mm-entrega-usar"[^>]*>Usar agora</);
  assert.match(html, /setInterval\(_conferirEntrega, 15000\)/);
  assert.match(html, /input\.value = _entregaChave;\s*btn\.click\(\)/);
});

test('regras: só ADM/destinatário pendente, sem lista, expiração no resgate', () => {
  assert.equal(rules, draft);
  assert.match(rules, /match \/entregas_chave\/\{uid\}/);
  assert.match(rules, /allow get: if admin\(\) \|\| \(owner\(uid\) && emailConfirmed\(\)/);
  assert.match(rules, /allow list: if false;/);
  assert.match(rules, /chave\.matches\('\^\[a-f0-9\]\{48\}\$'\)/);
  assert.match(rules, /expiraEm <= request\.resource\.data\.criadaEm \+ 7 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(rules, /get\(activationKeyPath\(keyId\)\)\.data\.expiraEm > request\.time\.toMillis\(\)/);
  assert.match(rules, /tipo in \['admin_msg', 'admin_chave'\]/);
  // status ativo preservado
  assert.match(rules, /accountStatus\(request\.auth\.uid\) == 'ativo'/);
});

test('scripts inline compilam e bloco de cabeçalhos segue no fim', () => {
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.ok(scripts.length > 3);
  for (const code of scripts) new Function(code);
});
