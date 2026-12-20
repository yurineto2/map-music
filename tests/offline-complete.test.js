'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

test('app shell offline: cache versionado, abertura instantânea e limpeza', () => {
  assert.match(sw, /map-music-shell-v9/);
  assert.match(sw, /icon-maskable-512\.png/);
  assert.match(sw, /map-music-runtime-/);
  assert.match(sw, /cdnjs\.cloudflare\.com/);
  // Navegação sai do cache na hora e atualiza atrás; HTML novo avisa
  // a página para recarregar ainda no splash.
  assert.match(sw, /if \(isNavigation && cached\)/);
  assert.match(sw, /SHELL_ATUALIZADO/);
});

test('fila de sincronização offline persistente com backoff', () => {
  assert.match(html, /_SYNC_QUEUE_KEY = 'map_sync_queue_v1'/);
  assert.match(html, /function _marcarSyncPendente\(opcoes\)/);
  assert.match(html, /function _processarFilaSync\(\)/);
  assert.match(html, /atrasos = \[30000, 60000, 120000, 300000, 900000, 1800000\]/);
  assert.match(html, /window\.addEventListener\('online', function\(\) \{\n  _ocultarAvisoOffline\(\);\n  _processarFilaSync\(\);/);
  assert.match(html, /Alterações sincronizadas/);
  assert.match(html, /Sem conexão — alterações salvas neste aparelho/);
});

test('edição offline não é sobrescrita pela nuvem no boot', () => {
  assert.match(html, /if \(_syncPendente\(\)\) \{\n        \/\/ Edição offline ainda não subiu/);
  assert.match(html, /if \(_syncPendente\(\)\) \{ _processarFilaSync\(\); return false; \}/);
  // Fila de outra conta não bloqueia a conta atual.
  assert.match(html, /fila\.uid === uidAtual/);
});

test('funções que exigem servidor avisam com clareza offline', () => {
  assert.match(html, /Sem internet para a conexão simples\. Use a reserva por QR/);
  assert.match(html, /reserva por QR abaixo funciona só no Wi-Fi/);
  assert.match(html, /Amigos e convites precisam de internet/);
  assert.match(html, /window\.addEventListener\('offline', function\(\) \{\n  _mostrarAvisoOffline\(\);/);
});
