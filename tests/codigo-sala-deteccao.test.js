'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('código digitado/convite antigo detecta a sala Wi-Fi', () => {
  assert.match(html, /async function _salaRedirecionarParaRede\(codigo\)/);
  assert.match(html, /window\._fb\.redeObterSalaSimples\(codigo\)/);
  assert.match(html, /if \(!sala \|\| sala\.status !== 'ok'\) return false;/);
  assert.match(html, /_redeMostrarTela\('tab-rede-entrar'\);/);
  assert.match(html, /input\.value = codigo;/);
  assert.match(html, /await redeEntrarCodigoCurto\(\);/);
  // Convite antigo convite_sala entra pelo mesmo caminho Wi-Fi.
  assert.match(html, /fn: "_salaRedirecionarParaRede\('/);
});

test('sem tela nem fluxo da sala pela nuvem', () => {
  assert.doesNotMatch(html, /Via Firebase|entrarNaSala|_salaRedirecionarParaFirebase|tab-criar|tab-entrar/);
  const rede = html.slice(html.indexOf('async function redeEntrarCodigoCurto()'), html.indexOf('async function redeEntrarCodigoCurto()') + 1800);
  assert.match(rede, /não encontrada\. Confira os 4 dígitos e se o anfitrião está com a sala aberta/);
});
