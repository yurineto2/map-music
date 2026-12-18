'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('próxima música fixa no indicador do show, igual para anfitrião e visitante', () => {
  assert.match(html, /id="perf-next"><span>A seguir<\/span><span class="perf-next-nome" id="perf-next-nome">/);
  assert.match(html, /function _atualizarProximaShow\(nome, bpmProx\)/);
  // Anfitrião atualiza pelo indicador e pelo alerta; entrar no show também avisa
  assert.match(html, /_atualizarProximaShow\(_proxInd \? _proxInd\.name : null/);
  assert.match(html, /if \(!isViewer\) _mostrarAlertaProxima\(\);/);
  // Visitante recebe no payload (rede e Firebase usam o mesmo estado)
  assert.match(html, /nextSongBpm: \(function\(\)/);
  assert.match(html, /setlistTotal: _getShowSongs\(\)\.length/);
  assert.match(html, /_atualizarProximaShow\(_proximaNome, estado\.nextSongBpm \|\| null\)/);
  // Fallback usa posição na setlist, nunca índice da biblioteca do anfitrião
  assert.match(html, /estado\.setlistNomes\[_setlistPosViewer \+ 1\]/);
  assert.doesNotMatch(html, /setlistNomes\[_posViewer \+ 1\]/);
});

test('rolagem do visitante é pessoal e o anfitrião nunca a ativa', () => {
  assert.match(html, /function _marcarRolagemLocal\(\) \{ if \(isViewer\) window\._viewerRolagemLocal = true; \}/);
  assert.doesNotMatch(html, /estado\.scrollSpeed/);
  assert.doesNotMatch(html, /_viewerRolagemLocal = false/);
  assert.match(html, /Rolagem no seu aparelho/);
});

test('comandos da sala são só do anfitrião, sem botão morto para o visitante', () => {
  assert.match(html, /function navegarSetlist\(dir, opcoes\) \{\s*if \(isViewer\)/);
  assert.match(html, /function transposeAll\(dir\) \{\s*if \(isViewer\)/);
  assert.match(html, /body\.viewer-mode \.toolbar-central \.tool-group,\s+body\.viewer-mode #btn-adicionar-parte/);
});

test('fonte do visitante não grava na biblioteca própria pelo índice do anfitrião', () => {
  assert.match(html, /if \(!isViewer && currentSongIndex >= 0 && songs\[currentSongIndex\] && songs\[currentSongIndex\]\.fonteShow\)/);
  assert.match(html, /if \(!isViewer && currentSongIndex >= 0 && songs\[currentSongIndex\]\) \{\s*songs\[currentSongIndex\]\.fonteShow = novo;/);
});

test('visitante sai/entra do show só no aparelho dele', () => {
  assert.match(html, /window\._viewerSaiuDoShow = true;/);
  assert.match(html, /!\(isViewer && window\._viewerSaiuDoShow\)/);
  assert.match(html, /if \(!isViewer\) _salvarHistoricoShow\(\);/);
  assert.match(html, /if \(!isViewer\) limparShowEvento\(\);/);
});

test('botão Sala acessível também no Modo Show, sem cobrir o alerta', () => {
  assert.doesNotMatch(html, /body\.performance-mode #sala-fab,body\.performance-mode #sala-painel\{display:none/);
  assert.match(html, /body\.performance-mode #sala-fab\{bottom:calc\(88px/); // empilhado acima do play do pad (canto esquerdo do Show)
  assert.match(html, /#show-proxima-alerta\.show \{ bottom: calc\(156px/);
  // Pílula vermelha continua só dentro do show
  assert.match(html, /body\.performance-mode \.perf-song-indicator \{ display: flex; \}/);
  assert.doesNotMatch(html, /body\.viewer-mode \.perf-song-indicator/);
});
