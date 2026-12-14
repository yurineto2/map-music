'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('estado offline mora num selo discreto no cabeçalho, sem banner inferior', () => {
  assert.match(html, /id="mm-conexao-selo"/);
  assert.match(html, /function _atualizarSeloConexao\(\)/);
  assert.match(html, /texto = 'MODO OFF-LINE'/);
  assert.match(html, /texto = 'LIMITE DIÁRIO'/);
  assert.match(html, /texto = 'SINCRONIZANDO…'/);
  assert.match(html, /texto = 'SINCRONIZADO'/);
  // Os banners grandes de baixo, que cobriam cifras e botões, sumiram.
  assert.doesNotMatch(html, /mm-offline-aviso/);
  assert.doesNotMatch(html, /mm-sync-aviso/);
  assert.doesNotMatch(html, /bottom:calc\(14px \+ env\(safe-area-inset-bottom/);
  assert.doesNotMatch(html, /bottom:calc\(58px \+ env\(safe-area-inset-bottom/);
});

test('selo não atrapalha o modo show e a lógica offline segue intacta', () => {
  // No modo show o cabeçalho inteiro some; o selo vai junto.
  assert.match(html, /body\.performance-mode \.app-header/);
  assert.match(html, /function _mostrarAvisoOffline\(erro\)/);
  assert.match(html, /function _ocultarAvisoOffline\(\)/);
  assert.match(html, /function _mostrarAvisoSync\(texto\)/);
  assert.match(html, /_SYNC_QUEUE_KEY = 'map_sync_queue_v1'/);
});
