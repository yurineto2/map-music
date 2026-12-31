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
  // Chat rápido sem reler tudo: aberto 3s / fechado 25s, mas a consulta
  // incremental por cursor (_t >= último visto) custa o mínimo de
  // 1 leitura quando não há mensagem nova — menos cota que os antigos
  // 50 documentos a cada 8s/60s.
  assert.match(html, /var intervalo = _chatGlobalAberto \? 3000 : 25000;/);
  assert.match(html, /\[\['_t', '>=', String\(_chatGlobalCursor\)\]\]/);
  assert.match(html, /if \(document\.visibilityState === 'hidden'\) return; \/\/ cota/);
  assert.match(html, /_fbMarcarOnline\(true\); \/\/ heartbeat/);
  assert.match(html, /map_backup_hash_v1/);
  assert.match(html, /_perfisAmigosCache/);
});
