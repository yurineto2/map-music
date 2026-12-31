'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('segurar não abre menu do navegador fora de campo editável', () => {
  assert.match(html, /html, body \{ -webkit-touch-callout: none; \}/);
  assert.match(html, /img, a \{ -webkit-user-drag: none; -webkit-touch-callout: none; \}/);
  assert.match(html, /document\.addEventListener\('contextmenu', function\(e\) \{\s+if \(!_alvoEditavel\(e\)\) e\.preventDefault\(\);[\s\S]*?_cifraSegurandoAbrir\(_cifraSegurando\);/);
  assert.match(html, /document\.addEventListener\('selectstart', function\(e\) \{\s+if \(!_alvoEditavel\(e\)\) e\.preventDefault\(\);\s+\}, true\);/);
  assert.match(html, /document\.addEventListener\('dragstart', function\(e\) \{[\s\S]{0,200}closest\('\[draggable="true"\]'\)\)\) e\.preventDefault\(\);/);
  // campo editável mantém menu/seleção (colar na cifra, copiar ID por botão)
  assert.match(html, /function _alvoEditavel\(e\) \{[\s\S]*?el\.tagName === 'TEXTAREA'[\s\S]*?el\.tagName === 'INPUT'/);
  assert.match(html, /-webkit-touch-callout: default;\s+-webkit-user-select: text;/);
  assert.match(html, /\[draggable="true"\] \{ -webkit-user-drag: element; \}/);
});

test('swipe da seção: esquerda abre, direita fecha, seguindo o dedo', () => {
  assert.match(html, /var base = typeof g\.base === 'number' \? g\.base/);
  assert.match(html, /return Math\.max\(-\(limiteTotal \+ 48\), Math\.min\(limiteTotal \+ 48, base \+ dx\)\);/);
  assert.match(html, /_partDefinirAcoes\(g\.part, posicaoFinal < -36\);/);
  assert.doesNotMatch(html, /var abrir = g\.aberta \? dx > -36/);
  // simulação do limiar sobre a posição final
  const decide = (aberta, dx) => ((aberta ? -168 : 0) + dx) < -36;
  assert.equal(decide(false, -60), true);   // puxou p/ esquerda: abre
  assert.equal(decide(false, -20), false);  // puxou pouco: volta
  assert.equal(decide(true, 140), false);   // aberta + puxou p/ direita: fecha
  assert.equal(decide(true, 60), true);     // aberta + puxou pouco: continua aberta
  assert.equal(decide(true, -20), true);    // aberta + mais esquerda: continua aberta
  // swipe pode começar sobre Excluir, sem virar arrastar ao segurar
  assert.match(html, /var _sobreBotao = !!e\.target\.closest\('\.part-acao-btn, \.part-opcoes-btn'\)/);
  assert.match(html, /if \(_partGesto !== g \|\| g\.modo \|\| g\.semArrastar\) return;/);
});

test('vermelho suave meio transparente nas opções e vizinhos do show', () => {
  assert.match(html, /\.part-acao-excluir \{ background: #b23a46; \}/); // opaco: sem fantasma no swipe
  assert.doesNotMatch(html, /\.part-acao-excluir \{ background: #b4232e/);
  assert.match(html, /body\.performance-mode #sala-fab\{border-color:rgba\(255,90,100,\.45\);background:rgba\(52,14,18,\.94\)/);
  assert.match(html, /\.rep-item\.atual \.rep-pos \{ background:rgba\(255,80,92,0\.78\)/);
});

test('sem dica de gesto; título e artista no topo da cifra', () => {
  assert.doesNotMatch(html, /part-gestos-dica|Puxe uma seção para a esquerda/);
  assert.match(html, /<div id="cifra-cabecalho">[\s\S]*?id="cifra-nav-anterior"[\s\S]*?<div id="cifra-titulo-linha"><div id="cifra-titulo"><\/div><\/div><div id="cifra-subtitulo"><span id="cifra-artista"><\/span><span id="cifra-bpm"><\/span><span id="cifra-tom"><\/span><\/div>[\s\S]*?id="cifra-nav-proxima"/);
  assert.match(html, /#cifra-titulo \{\s+font-size: clamp\(22px, 4\.5vw, 32px\)/);
  assert.match(html, /function _atualizarCabecalhoCifra\(nome, artista, bpmSalvo, capoSalvo, tomSalvo, tomOriginalSalvo\)/);
  assert.doesNotMatch(html, /_impMeta|_cifraImportadaMetadados/);
  assert.match(html, /_atualizarCabecalhoCifra\(estado\.currentSongName, estado\.currentSongArtista \|\| '', estado\.currentSongBpm \|\| null, estado\.currentSongCapo \|\| 0, estado.currentSongTomAtual/);
});
