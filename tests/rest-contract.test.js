'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('mensagens do chat não enviam foto acima do limite aceito pelas regras', () => {
  assert.match(source, /foto\.length <= 100000 \? foto : ''/);
});

test('estatísticas REST usam somente os quatro campos autorizados pelas regras', () => {
  assert.match(source, /const permitidos = \['totalMusicas','totalEventos','bpmMedio','ultimaMusica'\]/);
  assert.doesNotMatch(source, /estatisticas\/' \+ uid, \{ \.\.\.dados, uid \}/);
});

test('presença e perfil público normalizam nome, instrumento e profileId', () => {
  assert.match(source, /const nomeSeguro = String\(nome \|\| ''\)\.trim\(\)\.slice\(0, 80\)/);
  assert.match(source, /const instrumentoSeguro = String\(instrumento \|\| ''\)\.trim\(\)\.slice\(0, 60\)/);
  assert.match(source, /const idSeguro = String\(profileId\)\.slice\(0, 8\)/);
});

test('mensagem de erro 403 nunca recomenda liberar leitura e gravação globalmente', () => {
  assert.doesNotMatch(source, /allow read, write: if true/);
  assert.match(source, /Revise a regra específica sem ampliar permissões globalmente/);
});
