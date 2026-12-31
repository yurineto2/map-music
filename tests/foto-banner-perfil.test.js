'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const rules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.txt'), 'utf8');

test('banner sincroniza com o Firestore (antes ficava só no aparelho)', () => {
  // upload e remoção enviam bannerFoto; editor sobe só posição e salvar
  // sem tocar nunca grava null por campo não carregado (1.4.22)
  assert.match(html, /_sincronizarBannerPerfil\(\{ bannerFoto: base64/);
  assert.doesNotMatch(html, /_sincronizarBannerPerfil\(\{ bannerFoto: perfil\.bannerFoto/);
  assert.match(html, /_sincronizarBannerPerfil\(\{ bannerFoto: null,/);
  assert.match(html, /if \(bannerConhecido && perfil\.bannerFoto\) fbData\.bannerFoto = perfil\.bannerFoto;/);
  assert.doesNotMatch(html, /fbData\.bannerFoto = perfil\.bannerFoto \|\| null;/);
  // regras publicadas já aceitam o campo com folga sobre o orçamento do cliente
  assert.match(rules, /optionalProfileString\('bannerFoto', 700000\)/);
  assert.match(html, /_PERFIL_IMG_MAX_CHARS = 650000/);
});

test('foto e banner em alta qualidade, sem o teto que embaçava', () => {
  assert.match(html, /function _imagemPerfilDataUrl\(img, maxW, maxH, maxPixels\)/);
  assert.match(html, /_imagemPerfilDataUrl\(img, 1024, 1024, 800 \* 800\)/); // foto
  assert.match(html, /_imagemPerfilDataUrl\(img, 1920, 1920, 1600000\)/); // banner
  assert.match(html, /imageSmoothingQuality = 'high'/);
  assert.match(html, /toDataURL\('image\/webp'/);
  assert.doesNotMatch(html, /MAX_W = 1200, MAX_H = 400/);
  assert.doesNotMatch(html, /const MAX = 400;/);
  assert.doesNotMatch(html, /toDataURL\('image\/jpeg', 0\.75\)/);
  // imagem impossível de preparar: mensagem clara, sem salvar lixo
  assert.match(html, /Não foi possível preparar essa capa/);
  assert.match(html, /Não foi possível preparar essa foto/);
});

test('banner exibido com cover só no perfil e perfil público, nunca no card', () => {
  assert.match(html, /function _bannerBackgroundSize\(zoom\)/);
  assert.ok((html.match(/_bannerBackgroundSize\(/g) || []).length >= 4);
  assert.doesNotMatch(html, /backgroundSize = \(u\.bannerZoom \|\| 100\) \+ '%'/);
  assert.doesNotMatch(html, /background-size:cover, cover;background-repeat:no-repeat, no-repeat/);
  assert.match(html, /_ppBanner\.style\.backgroundSize = _bannerBackgroundSize/);
  // cache curto: banner novo de amigo aparece logo
  assert.match(html, /Date\.now\(\) - c\.em < 60000/);
});
