'use strict';
// Regressões 2026-12-15: limpar deixava título; show da importada
// rodava o álbum da biblioteca em vez da cifra da tela principal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('limpar seção limpa também cabeçalho e metadados', () => {
  const reset = html.slice(html.indexOf('function resetSection()'));
  assert.doesNotMatch(reset, /_cifraImportadaMetadados/);
  assert.match(reset, /_atualizarCabecalhoCifra\('', ''\);/);
  assert.match(reset, /delete _gridLimpar\.dataset\.lastParts;/);
  assert.match(reset, /window\._showFonteTelaAtual = true;/);
});



test('biblioteca só quando acionada/escolhida', () => {
  // swipe/setas no título escolhe a lista
  const titulo = html.slice(html.indexOf('function navegarMusicaTitulo(dir)'));
  assert.match(titulo, /window\._showFonteTelaAtual = false; \/\/ swipe\/setas no título escolheu a lista/);
  // abrir música na biblioteca e show de evento também escolhem
  assert.match(html, /window\._showFonteTelaAtual = false; \/\/ música acionada\/escolhida na biblioteca/);
  assert.match(html, /window\._showFonteTelaAtual = false; \/\/ evento acionado\/escolhido/);
});

test('swipe no painel escuro do título funciona na aba inicial e no evento', () => {
  // touch-action em toda a cadeia do painel (não herda)
  assert.match(html, /#cifra-cabecalho-texto, #cifra-titulo, #cifra-subtitulo,\n#cifra-artista, #cifra-bpm, #cifra-tom \{ touch-action: pan-y; \}/);
  // dispara no movimento com captura e preventDefault horizontal
  assert.match(html, /cab\.setPointerCapture\(e\.pointerId\)/);
  assert.match(html, /cab\.addEventListener\('pointermove', function\(e\) \{ tentar\(e\); \}, \{ passive: false \}\);/);
  assert.match(html, /if \(e\.cancelable\) e\.preventDefault\(\); \/\/ horizontal é swipe/);
  // sessão atual: swipe/setas acionam biblioteca/evento pela ponta
  assert.match(html, /var _alvo = dir > 0 \? _listaEscolha\[0\] : _listaEscolha\[_listaEscolha\.length - 1\];/);
  // show de evento/biblioteca: swipe no título troca de música
  assert.match(html, /if \(emShow\) \{ navegarSetlist\(dir\); return; \}/);
  // fonte: música aberta pelo evento segue a ordem do evento
  assert.match(html, /showSetlist = _idsFonte;/);
  assert.match(html, /showSetlistPos = _idsFonte\.indexOf\(Number\(id\)\);/);
});
