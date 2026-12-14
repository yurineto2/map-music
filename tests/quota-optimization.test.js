'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('sala só Wi-Fi: broadcast imediato direto, sem Firestore', () => {
  assert.doesNotMatch(html, /atualizarEstadoSala|ouvirSala|renovarHostSala|renovarPresencaSala/);
  assert.match(html, /if \(_hash === _broadcastUltimoHash\) return;/);
});

test('admin: pendentes por consulta filtrada com limite, a cada 3 min', () => {
  assert.match(html, /listarUsuariosPendentes\(20\)/);
  assert.match(html, /\[\['status','==','pendente'\]\], null, limite \|\| 20, true/);
  assert.match(html, /_admCadastrosWatchTimer = setInterval\(verificar, 180000\)/);
  assert.doesNotMatch(html, /listarTodosUsuarios\(200\);\n\s*if \(!Array\.isArray\(usuarios\)\) return;/);
});

test('chat, status, presença e backup economizam cota', () => {
  assert.match(html, /_chatGlobalAberto \? 8000 : 60000/); // chat: aberto 8s, fechado 60s p/ badge
  assert.match(html, /orderField: '_t'/); // consulta ordenada, 50 recentes
  assert.match(html, /if \(document\.visibilityState === 'hidden'\) return; \/\/ cota/);
  assert.match(html, /_fbMarcarOnline\(true\); \/\/ heartbeat/);
  assert.match(html, /map_backup_hash_v1/);
  assert.match(html, /_perfisAmigosCache/);
});
