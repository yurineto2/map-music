'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('perfil exibido vem do público, inclusive para admin; privado só completa o dono', () => {
  const fn = html.match(/async carregarPerfilPorUid\(uid\) \{[\s\S]*?\n    \},/)[0];
  assert.match(fn, /_getComRetry\('perfis_publicos\/' \+ uid\)/);
  assert.doesNotMatch(fn, /_sessionEhAdmin/);
  assert.match(fn, /if \(!ehDono\) return dadosPublicos;/);
  // dono: privado completa sem apagar banner que só existe no público
  assert.match(fn, /v !== null && v !== undefined && v !== ''/);
});

test('banner ao abrir perfil pré-carrega com fallback elegante e url citada', () => {
  assert.match(html, /const bannerSrc = _imgSeguraAmigo\(u\.bannerFoto/);
  assert.match(html, /_imgBanner\.onload = function\(\) \{[\s\S]*?url\("' \+ bannerSrc \+ '"\)/);
  assert.match(html, /_imgBanner\.onerror = function\(\) \{[\s\S]*?linear-gradient\(135deg,#0d2918,#0a1a10\)/);
  assert.match(html, /_bannerBackgroundSize\(u\.bannerZoom \|\| 100\)/);
});

test('cura do banner velho aposentada; abrir o Perfil lê a capa da nuvem', () => {
  assert.doesNotMatch(html, /function _curarBannerLocal\(\)/);
  assert.doesNotMatch(html, /_curarBannerLocal\(\);/);
  assert.match(html, /_aplicarBannerFoto\(perfil\.bannerFoto \|\| null\);/);
  assert.match(html, /_perfilSincronizarNuvem\(perfil\);/);
});

test('sem botão Ver nos cards; toque no card abre perfil; lixeirinha desfaz com confirmação', () => {
  assert.doesNotMatch(html, /btnVerPerfil/);
  assert.doesNotMatch(html, />Ver<\/button>/);
  assert.match(html, /class="amigo-info" data-uid="\$\{_aUid\}" role="button" tabindex="0"[^>]*onclick="verPerfilUsuario\(this\.dataset\.uid\)"/);
  assert.match(html, /title="Desfazer amizade" aria-label="Desfazer amizade"/);
  assert.match(html, /event\.stopPropagation\(\);removerAmigo\(this\.dataset\.uid,this\.dataset\.nome\)/);
  assert.match(html, /'Desfazer amizade\?'/);
  assert.match(html, /'Desfazer amizade', 'rgba\(255,60,60,0\.85\)'/);
  // falha não finge sucesso; sucesso limpa caches/lista
  assert.match(html, /if \(ok !== true\) \{ showToast\('Não foi possível desfazer a amizade/);
  assert.match(html, /delete window\._perfisAmigosCache\[uid\]/);
  // busca de quem já é amigo não mostra Ver perfil
  assert.doesNotMatch(html, /Ver perfil<\/button>/);
});
