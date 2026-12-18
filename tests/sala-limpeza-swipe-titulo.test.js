'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('anfitrião encerra: visitante zera tela e dados da sala', () => {
  assert.match(html, /msg\.tipo === 'encerrada'[\s\S]*?_redeSairViewer\(false\);/);
  assert.doesNotMatch(html, /_redeViewerCaiu\('o anfitrião encerrou a sala'\)/);
  assert.match(html, /function _salaLimparDados\(zerarTela\)/);
  assert.match(html, /window\._ultimoEstadoSala = null;/);
  assert.match(html, /window\._viewerUltimoNomeMusica = null;/);
  assert.match(html, /currentSongIndex = -1;/);
  assert.match(html, /_atualizarCabecalhoCifra\('', ''\);/);
  assert.match(html, /\['INTRO', 'VERSO', 'REFRÃO', 'PONTE', 'FINAL'\]/);
  assert.match(html, /delete grid\.dataset\.lastParts;/);
  // sair manual/queda também zera; não restaura música pelo índice do host
  assert.doesNotMatch(html, /if \(restaurar && currentSongIndex >= 0/);
  // anfitrião limpa a sala sem apagar a música dele
  assert.match(html, /_salaLimparDados\(false\);/);
  assert.match(html, /_salaLimparDados\(true\);/);
});

test('título: setas bonitinhas e swipe próxima/anterior no modo editar', () => {
  assert.match(html, /id="cifra-nav-anterior" onclick="navegarMusicaTitulo\(-1\)"/);
  assert.match(html, /id="cifra-nav-proxima" onclick="navegarMusicaTitulo\(1\)"/);
  assert.match(html, /body\.performance-mode \.cifra-nav-btn, body\.viewer-mode \.cifra-nav-btn \{ display: none; \}/);
  assert.match(html, /function navegarMusicaTitulo\(dir\)/);
  assert.doesNotMatch(html, /songs\[currentSongIndex\]\.parts = _partesDaTela\(\);/); // swipe não salva sozinho
  assert.match(html, /Salve a alteração antes de trocar de música/);
  assert.match(html, /navegarSetlist\(dir, \{ editar: true \}\);/);
  const ini = html.indexOf('function _swipeTituloDirecao');
  const fim = html.indexOf('\n(function() {', ini);
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(html.slice(ini, fim) + '\nthis.dir = _swipeTituloDirecao;', ctx);
  assert.equal(ctx.dir(-80, 5), 1);   // direita→esquerda: próxima
  assert.equal(ctx.dir(80, 5), -1);   // esquerda→direita: anterior
  assert.equal(ctx.dir(-30, 2), 0);   // curto demais
  assert.equal(ctx.dir(-80, 70), 0);  // vertical: rolagem, não swipe
});
