'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('cards de amigos/busca/sugestões/pendentes sem ID, só nome e Instrumento:', () => {
  assert.doesNotMatch(html, /class="amigo-id"/);
  assert.doesNotMatch(html, /_botaoCopiarIdHtml/);
  const rotulos = html.match(/amigo-inst">Instrumento: |amigo-inst">Instrumento: ' \+/g) || [];
  assert.ok(rotulos.length >= 5, 'cinco cards com rótulo Instrumento:');
  assert.match(html, /Instrumento: \$\{_ve\(_instrumentoNome\(a\.inst\) \|\| 'não informado'\)\}/);
  // ID + copiar + banner continuam no perfil aberto e no próprio
  assert.match(html, /id="pp-copiar-id"/);
  assert.match(html, /onclick="copiarProfileId\(event\)"/);
  assert.match(html, /id="pp-banner"/);
});

test('entrar no app marca presença na hora, inclusive login depois do boot', () => {
  assert.match(html, /function _mostrarApp\(\) \{[\s\S]*?_iniciarPresencaOnline\(\)/);
  assert.match(html, /function _iniciarPresencaOnline\(\) \{\s*_fbMarcarOnline\(\);/);
  assert.match(html, /window\.addEventListener\('firebase-ready', function\(\) \{\s*_iniciarPresencaOnline\(\);/);
  // heartbeat 2 min dentro da janela de 6 min de amigosOnline
  assert.match(html, /\}, 2 \* 60 \* 1000\);/);
  assert.match(html, /const TIMEOUT = 6 \* 60 \* 1000;/);
  // sem sessão autenticada não marca; sem nome local não desiste
  assert.match(html, /if \(!uid\) return; \/\/ sem sessão autenticada/);
  assert.match(html, /perfil\.nome \|\| 'Músico'/);
  // sair/fechar apaga
  assert.match(html, /window\.addEventListener\('beforeunload', _fbMarcarOffline\)/);
  assert.match(html, /window\.addEventListener\('pagehide', function\(\) \{\s*_fbMarcarOffline\(\)/);
});

test('pontinho atualiza com Amigos aberto e para ao fechar; perfil mostra presença', () => {
  assert.match(html, /data-presenca-uid="\$\{_aUid\}"/);
  assert.match(html, /_presencaAmigosTimer = setInterval\(_atualizarPontosOnlineAmigos, 20000\)/);
  assert.match(html, /function fecharModalAmigos\(\) \{\s*_pararPontosOnlineAmigos\(\);/);
  assert.match(html, /id="pp-presenca"/);
  assert.match(html, /'Online agora' : 'Offline'/);
});
