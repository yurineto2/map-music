'use strict';
// Regra 2026-12-15: biblioteca passa a biblioteca toda; show do evento
// mostra nome/artista/dados e só anda nas músicas do evento.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('show do evento carrega pelo caminho da biblioteca, com cabeçalho', () => {
  const ativar = html.slice(html.indexOf('function ativarShowEvento('),
    html.indexOf('function limparShowEvento()'));
  assert.match(ativar, /window\._showFonteEventoId = ev\.id;/);
  assert.match(ativar, /loadSong\(startId\);\s*\n\s*atualizarIndicador\(\);/);
  // cabeçalho completo: nome, artista, tom, BPM e capo
  assert.match(html, /function _atualizarCabecalhoCifra\(nome, artista, bpmSalvo, capoSalvo, tomSalvo\)/);
  assert.match(html, /_extras\.push\('Tom ' \+ _tom\)/);
  assert.match(html, /currentSong\.tom \|\| currentSong\.tonalidade/);
});

test('show do evento só anda nas músicas do evento', () => {
  assert.match(html, /if \(showSetlist && showSetlist\.length > 0\) \{\s*\n\s*return showSetlist\.map\(id => songs\.find\(s => s\.id === id\)\)\.filter\(Boolean\);/);
  const nav = html.slice(html.indexOf('function navegarSetlist('),
    html.indexOf('function navegarMusicaTitulo('));
  assert.match(nav, /if \(posAtual === -1\) \{[\s\S]{0,300}flashSwipe\(dir < 0 \? 'INICIO' : 'FIM'\); return;/);
});

test('biblioteca não é sequestrada por evento antigo ao reentrar no show', () => {
  const show = html.slice(html.indexOf('function _ativarModoShow()'),
    html.indexOf('function _desativarModoShow()'));
  assert.match(show, /Number\(window\._showFonteEventoId\) === Number\(window\._lastShowEventoId\)/);
  assert.match(show, /_ev\.musicIds\.map\(Number\)\.includes\(_cur\.id\)/);
  // abrir pela biblioteca limpa a fonte do evento
  assert.match(html, /limparShowEvento\(\);\s*\n\s*window\._showFonteEventoId = null;\s*\n\s*window\._lastShowEventoId = null;/);
  // música fora da lista do evento desfaz a fonte no loadSong
  assert.match(html, /!showSetlist\.map\(Number\)\.includes\(id\)/);
});
