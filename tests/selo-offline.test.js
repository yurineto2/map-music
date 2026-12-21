'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('sincronizando é indicador pequeno no canto esquerdo, sem faixa', () => {
  assert.match(html, /id="mm-conexao-selo"/);
  assert.match(html, /function _atualizarSeloConexao\(\)/);
  // Fora do cabeçalho: não empurra nome nem botões.
  const header = html.slice(html.indexOf('<header class="app-header">'),
    html.indexOf('</header>', html.indexOf('<header class="app-header">')));
  assert.ok(!header.includes('mm-conexao-selo'));
  assert.match(html, /#mm-conexao-selo \{[^}]*position:fixed;[^}]*left:max\(12px, env\(safe-area-inset-left, 0px\)\);[^}]*bottom:calc\(var\(--acoes-bottom\) \+ var\(--acoes-altura\) \+ 10px\);[^}]*pointer-events:none;/);
  assert.match(html, /body:has\(#sala-fab\.visivel\) #mm-conexao-selo/);
  assert.match(html, /body\.performance-mode #mm-conexao-selo \{ display:none !important; \}/);
  // Estados claros PT/EN/ES, sem banner grande.
  for (const t of ['SINCRONIZANDO…', 'SYNCING…', 'SINCRONIZADO', 'SYNCED',
      'OFF-LINE', 'OFFLINE', 'SIN CONEXIÓN', 'LIMITE DIÁRIO',
      'DAILY LIMIT', 'LÍMITE DIARIO'])
    assert.ok(html.includes("'" + t + "'"), t);
  assert.match(html, /estado-offline/);
  assert.match(html, /estado-erro/);
  // Sincronizado some rápido.
  assert.match(html, /\}, 1400\);/);
  // Os banners grandes de baixo, que cobriam cifras e botões, sumiram.
  assert.doesNotMatch(html, /mm-offline-aviso/);
  assert.doesNotMatch(html, /mm-sync-aviso/);
  assert.doesNotMatch(html, /bottom:calc\(14px \+ env\(safe-area-inset-bottom/);
  assert.doesNotMatch(html, /bottom:calc\(58px \+ env\(safe-area-inset-bottom/);
});

test('selo não atrapalha o modo show e a lógica offline segue intacta', () => {
  // No modo show o indicador fica escondido, sem disputar o canto do pad.
  assert.match(html, /body\.performance-mode \.app-header/);
  assert.match(html, /function _mostrarAvisoOffline\(erro\)/);
  assert.match(html, /function _ocultarAvisoOffline\(\)/);
  assert.match(html, /function _mostrarAvisoSync\(texto\)/);
  assert.match(html, /_SYNC_QUEUE_KEY = 'map_sync_queue_v1'/);
});
