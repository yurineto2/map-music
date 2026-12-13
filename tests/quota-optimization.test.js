'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('sala: participantes em cache de 30s, pausa em aba oculta, backoff em 429', () => {
  assert.match(html, /Date\.now\(\) - _ultimaLista >= 30000/);
  assert.match(html, /_viewersCache/);
  assert.match(html, /e\.status === 429\) \? 60000/);
  // Host: lista de participantes a cada 15s, não mais 3s.
  assert.match(html, /_erros \? Math\.min\(15000 \* Math\.pow\(2, _erros\), 120000\) : 15000/);
});

test('heartbeats da sala a cada 60s (sinal expira em 5 min nas regras)', () => {
  const timers = html.match(/renovarHostSala\(myRoomCode, uid\);[\s\S]{0,80}?\}, 60000\);/g) || [];
  assert.ok(timers.length >= 2, 'timers de host: ' + timers.length);
  assert.match(html, /renovarPresencaSala\(code, _getSalaUid\(\)\)[\s\S]{0,120}?\}, 60000\);/);
  // Host não relê a sala inteira no keepalive.
  assert.doesNotMatch(html, /Leitura do onlineCount: SEMPRE/);
});

test('broadcast de estado com debounce e deduplicação', () => {
  assert.match(html, /_broadcastTimer = setTimeout\(_broadcastEstadoAgora, 700\)/);
  assert.match(html, /if \(_hash === _broadcastUltimoHash\) return;/);
  // atualizarEstadoSala não faz leitura prévia (regras garantem o host).
  assert.match(html, /atualizarEstadoSala\(codigo, estado, online, ultimoAviso\) \{[\s\S]{0,200}?regras do Firestore garantem/);
});

test('admin: pendentes por consulta filtrada com limite, a cada 3 min', () => {
  assert.match(html, /listarUsuariosPendentes\(20\)/);
  assert.match(html, /\[\['status','==','pendente'\]\], null, limite \|\| 20, true/);
  assert.match(html, /_admCadastrosWatchTimer = setInterval\(verificar, 180000\)/);
  assert.doesNotMatch(html, /listarTodosUsuarios\(200\);\n\s*if \(!Array\.isArray\(usuarios\)\) return;/);
});

test('chat, status, presença e backup economizam cota', () => {
  assert.match(html, /\}, 15000, 30\n  \);/); // chat global: 15s, limite 30
  assert.match(html, /if \(document\.visibilityState === 'hidden'\) return; \/\/ cota/);
  assert.match(html, /_fbMarcarOnline\(true\); \/\/ heartbeat/);
  assert.match(html, /map_backup_hash_v1/);
  assert.match(html, /_perfisAmigosCache/);
});
