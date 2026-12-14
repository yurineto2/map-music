'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('código de sala via rede digitado na tela Via Firebase redireciona sozinho (foto 2026-12-14)', () => {
  // Sonda salas_rede/{codigo} e só redireciona se a sala via rede estiver ativa.
  assert.match(html, /async function _salaRedirecionarParaRede\(codigo\)/);
  assert.match(html, /window\._fb\.redeObterSalaSimples\(codigo\)/);
  assert.match(html, /if \(!sala \|\| sala\.status !== 'ok'\) return false;/);
  // Troca o transporte, preenche o código e segue o fluxo simples.
  assert.match(html, /definirTransporteSala\('rede'\);\s*_redeMostrarTela\('tab-rede-entrar'\);/);
  assert.match(html, /input\.value = codigo;/);
  assert.match(html, /Este código é de uma sala via rede — conectando pelo Wi-Fi/);
  assert.match(html, /await redeEntrarCodigoCurto\(\);/);
  // entrarNaSala sonda em permissao/nao_encontrada (o 403 da foto).
  const entrar = html.slice(html.indexOf('async function entrarNaSala()'), html.indexOf('async function entrarNaSala()') + 2600);
  assert.match(entrar, /tipo === 'permissao' \|\| tipo === 'nao_encontrada'/);
  assert.match(entrar, /await _salaRedirecionarParaRede\(code\)/);
});

test('código de sala Via Firebase digitado na tela via rede redireciona sozinho', () => {
  assert.match(html, /async function _salaRedirecionarParaFirebase\(codigo\)/);
  assert.match(html, /definirTransporteSala\('firebase'\);/);
  assert.match(html, /Este código é de uma sala via Firebase — conectando pela nuvem/);
  assert.match(html, /await entrarNaSala\(\);/);
  const rede = html.slice(html.indexOf('async function redeEntrarCodigoCurto()'), html.indexOf('async function redeEntrarCodigoCurto()') + 1800);
  assert.match(rede, /sala\.status === 'ausente' \|\| sala\.status === 'permissao'/);
  assert.match(rede, /await _salaRedirecionarParaFirebase\(codigo\)/);
  // Sala via rede encerrada/expirada não troca de transporte.
  assert.doesNotMatch(rede, /encerrada' \|\| sala\.status === 'expirada'\) && !_salaRedirecionando/);
});

test('trava anti-loop entre as duas telas', () => {
  assert.match(html, /var _salaRedirecionando = false;/);
  assert.equal((html.match(/_salaRedirecionando = true;/g) || []).length, 2);
  assert.equal((html.match(/finally \{ _salaRedirecionando = false; \}/g) || []).length, 2);
});

test('403 da sala Firebase não culpa mais as regras', () => {
  const entrar = html.slice(html.indexOf('async function entrarNaSala()'), html.indexOf('async function entrarNaSala()') + 3200);
  assert.doesNotMatch(entrar, /Verifique as Regras no Firebase Console/);
  assert.match(entrar, /não encontrada\. Confira os 4 dígitos e se o anfitrião está com a sala aberta/);
});

test('seletor de transporte evidente e selo de modo nas telas Firebase', () => {
  assert.match(html, /Como conectar\?/);
  assert.match(html, /Via Firebase<small>pela nuvem, de qualquer lugar<\/small>/);
  assert.match(html, /Via rede \(Wi-Fi\)<small>mesmo Wi-Fi, sem gastar o limite<\/small>/);
  assert.match(html, /\.sala-modo-btn \{[^}]*min-height:58px/);
  assert.match(html, /aria-pressed/);
  assert.match(html, /Sala via Firebase — sincroniza pela nuvem/);
  assert.match(html, /Entrar via Firebase — pela nuvem\. Se o código for de sala via rede, o app reconhece/);
});
