'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

test('notificação de solicitação leva a Pendentes destacando a pessoa', () => {
  assert.match(html, /adicionarNotif\('solicitacao_amizade'/);
  assert.match(html, /\{ tipo: 'pendentes', uid: s\.de \|\| '' \}/);
  assert.match(html, /async function abrirAmigosPendentes\(uidDestaque\)/);
  assert.match(html, /amigoTab\('pendentes'\)/);
  assert.match(html, /amigo-destaque/);
  assert.match(html, /onclick="abrirDestinoNotif\(/);
});

test('convite, amizade aceita e calendário têm destino; clique que abre o app também', () => {
  assert.match(html, /\{ tipo: 'amigos' \}/);
  assert.match(html, /\{ tipo: 'calendario' \}/);
  assert.match(html, /get\('destino'\)/);
  assert.match(sw, /destino=calendario/);
  assert.match(sw, /notificationclick/);
});

test('foto e banner do perfil público aparecem em busca, sugestões, pendentes e amigos', () => {
  assert.match(html, /function _amigoVisual\(u, nome\)/);
  assert.ok((html.match(/_amigoVisual\(/g) || []).length >= 6);
  assert.match(html, /_perfisPublicosDe\(sols\.map\(s => s\.de\)\)/);
  assert.match(html, /bannerFoto: p \? \(p\.bannerFoto/);
  assert.match(html, /profileId: p \? \(p\.profileId/);
  // fallback elegante: inicial quando não há foto, sem branco quebrado
  assert.match(html, /onerror="this\.remove\(\)"/);
  assert.doesNotMatch(html, /if \(false\) lista\.innerHTML = sols\.map/);
});
