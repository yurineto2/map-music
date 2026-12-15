'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function carregarParser() {
  const inicio = html.indexOf('let cifraMetadados =');
  const fim = html.indexOf('\nfunction aplicarCifra()', inicio);
  assert.ok(inicio > 0 && fim > inicio, 'parser de importação encontrado');
  const ctx = {};
  vm.createContext(ctx);
  const norm = html.slice(html.indexOf('function normStr'), html.indexOf('function ehAcorde'));
  vm.runInContext(norm + '\n' + html.slice(inicio, fim) +
    '\nthis.parsearCifra = parsearCifra; this.meta = () => cifraMetadados;', ctx);
  return ctx;
}

test('PDF Cifra Club: tab não apaga a primeira parte e lista final não gruda', () => {
  const { parsearCifra, meta } = carregarParser();
  const secoes = parsearCifra([
    'Tempo Perdido', 'Legião Urbana', 'Composição de: Alguém',
    'Tom : Em', 'Afinação: E A D G B E', '[Ritmo Padrão] 93 bpm',
    '[Intro] C7M Am7 Bm7 Em', 'C Am7 Bm7 Em',
    '[Tab - Intro]', 'C7M', 'E|---0---|', 'B|---1---|',
    '[Primeira Parte]', '[Tab - Estrofes]', 'C Am7', 'E|---0---|', 'B|---1---|',
    'C          Am7', 'linha de letra qualquer', 'Bm        Em', 'outra linha qualquer',
    '[Segunda Parte]', 'C Am7 Bm', 'linha qualquer', 'Em C Am7',
    '[Terceira Parte]', 'C Am7 Bm', 'linha qualquer', 'Em C Am7 Bm Em',
    'Am7 Bm Bm7 C C7M D5 E5 Em',
  ].join('\n'));
  assert.equal(secoes.map(s => s.titulo).join('|'), 'INTRODUÇÃO|VERSO|VERSO 2|VERSO 3');
  assert.match(secoes[1].conteudo, /C {2}Am7/);
  assert.match(secoes[1].conteudo, /Bm {2}Em/);
  assert.doesNotMatch(secoes[3].conteudo, /D5/);
  assert.equal(meta().titulo, 'Tempo Perdido');
  assert.equal(meta().artista, 'Legião Urbana');
  assert.equal(meta().tom, 'Em');
  assert.equal(meta().bpm, 93);
});

test('colado: título/artista colados, zero-width, repetições e acordes complexos', () => {
  const { parsearCifra, meta } = carregarParser();
  const zw = '​';
  const secoes = parsearCifra([
    'Coração ValenteAnderson Freire', 'Tom: C#m', '',
    '[Intro] C#m7(9) F#m/C#', '        B/D# B/A E/G# Am/E',
    '[Tab - Intro]', 'E|---0---|', 'B|---2---|',
    '[Primeira Parte]', 'C#m7(9)          F#m7(11)', 'linha qualquer aqui',
    '( C#m F#m/C# )',
    '[Pré-Refrão]', 'A B C#m', 'linha qualquer',
    '[Refrão]', 'E B/D# C#m A', 'linha qualquer',
    '[Segunda Parte]', 'C#m F#m', 'linha qualquer',
    '[Refrão]', 'E B/D# C#m A', 'linha qualquer',
    '[Solo] C#m F#m (stop)', '[Tab - Solo]', 'E|---4---|', 'B|---5---|',
    'palavra', '( C#m', '  F#m/C# B )',
    '[Refrão Final]', 'E B C#m A',
  ].join('\n').split('').join(zw).replaceAll(zw + '\n', '\n'));
  assert.equal(secoes.map(s => s.titulo).join('|'),
    'INTRODUÇÃO COM INVERSÃO|VERSO COM INVERSÃO|PRÉ-REFRÃO|REFRÃO COM INVERSÃO|VERSO 2|SOLO COM INVERSÃO|REFRÃO FINAL');
  assert.match(secoes[0].conteudo, /C#m7\(9\)/);
  assert.match(secoes[0].conteudo, /Am\/E/);
  assert.match(secoes[1].conteudo, /F#m7\(11\)/);
  assert.match(secoes[1].conteudo, /C#m {2}F#m\/C#/);
  assert.match(secoes[5].conteudo, /F#m\/C# {2}B/);
  assert.equal(meta().titulo, 'Coração Valente');
  assert.equal(meta().artista, 'Anderson Freire');
  assert.equal(meta().tom, 'C#m');
});

test('importador promete só formatos que lê e prévia tem título/artista editáveis', () => {
  assert.match(html, /TXT · PDF · DOCX/);
  assert.doesNotMatch(html, /accept="[^"]*\.doc,/);
  assert.match(html, /id="cifra-titulo-input"/);
  assert.match(html, /id="cifra-artista-input"/);
  assert.doesNotMatch(html, /SECAO_MAP/);
});

test('solo no fim vira SOLO FINAL e ponte é identificada', () => {
  const { parsearCifra } = carregarParser();
  const secoes = parsearCifra('[Ponte]\nAm G\nlinha qualquer\n[Solo]\nC G Am\n[Tab - Solo]\nE|---0---|');
  assert.equal(secoes.map(s => s.titulo).join('|'), 'PONTE|SOLO FINAL');
});

test('refrão igual não repete; refrão diferente entra', () => {
  const { parsearCifra } = carregarParser();
  const secoes = parsearCifra([
    '[Refrão]', 'E B C#m A', '[Verso]', 'C#m F#m',
    '[Refrão]', 'E B C#m A', '[Refrão]', 'E B A B',
  ].join('\n'));
  assert.equal(secoes.map(s => s.titulo).join('|'), 'REFRÃO|VERSO|REFRÃO');
  assert.match(secoes[2].conteudo, /E {2}B {2}A {2}B/);
});

test('extração real PDF: ritmo não vira seção e metadados chegam', () => {
  const { parsearCifra, meta } = carregarParser();
  const secoes = parsearCifra([
    'Tempo Perdido', 'Legião Urbana', 'Tom : Em',
    '[ Ritmo Padrão ] 93 bpm', '1 2 3 4',
    '[Intro] C7M Am7 Bm7 Em', 'C Am7 Bm7 Em',
    '[Tab - Intro]', 'E|---0---|',
    '[Primeira Parte]', '[Tab - Estrofes]', 'E|---0---|',
    'C Am7', 'linha qualquer', 'Bm Em', 'E palavra qualquer',
    '[Segunda Parte]', 'C Am7 Bm', 'linha qualquer', 'Em C Am7',
    '[Terceira Parte]', 'C Am7 Bm', 'linha qualquer', 'Em C Am7 Bm Em Bm',
    'Am7 Bm Bm7 C C7M D5', 'E5 Em',
  ].join('\n'));
  assert.equal(secoes.map(s => s.titulo).join('|'), 'INTRODUÇÃO|VERSO|VERSO 2|VERSO 3');
  assert.match(secoes[0].conteudo, /C7M {2}Am7/);
  assert.doesNotMatch(secoes.map(s => s.titulo + s.conteudo).join(' '), /Ritmo|Padrão/);
  assert.doesNotMatch(secoes[3].conteudo, /D5/);
  assert.equal(meta().titulo, 'Tempo Perdido');
  assert.equal(meta().artista, 'Legião Urbana');
  assert.equal(meta().tom, 'Em');
  assert.equal(meta().bpm, 93);
});

test('metadados antes do título na extração não escondem cabeçalho', () => {
  const { parsearCifra, meta } = carregarParser();
  parsearCifra(['Tom : Em', '[ Ritmo Padrão ] 93 bpm', 'Tempo Perdido', 'Legião Urbana', '[Intro] C Am7'].join('\n'));
  assert.equal(meta().titulo, 'Tempo Perdido');
  assert.equal(meta().artista, 'Legião Urbana');
  assert.equal(meta().bpm, 93);
});

test('PDF: marcador/metadado inteiro, reserva de título e cabeçalho importado', () => {
  assert.match(html, /_cifraPdfMetadados/);
  assert.match(html, /getMetadata\(\)/);
  assert.match(html, /acordes\.length >= 2 && naoAcordes\.length > 0/);
  assert.match(html, /_impMeta \? _impMeta\.titulo/);
  assert.match(html, /inpBpm\.value = window\._cifraImportadaMetadados\.bpm/);
});

test('refrão: idêntico uma vez; 1-2 notas diferentes vira outro na ordem', () => {
  const { parsearCifra } = carregarParser();
  const secoes = parsearCifra([
    '[Verso]', 'C Am7',
    '[Refrão]', 'E B C#m A',
    '[Verso 2]', 'C Am7 Bm',
    '[Refrão]', 'E B', 'C#m A',
    '[Refrão]', 'E B C#m A F#m',
    '[Refrão]', 'E B C#m A B',
  ].join('\n'));
  assert.equal(secoes.map(s => s.titulo).join('|'), 'VERSO|REFRÃO|VERSO 2|REFRÃO|REFRÃO');
  assert.match(secoes[3].conteudo, /F#m/);
  assert.equal(secoes[4].conteudo, 'E  B  C#m  A\nB');
});

test('deduplicação vale todas seções; nota diferente separa na ordem', () => {
  const { parsearCifra } = carregarParser();
  const secoes = parsearCifra([
    '[Intro] C Am7', '[Primeira Parte]', 'C Am7 Bm Em',
    '[Segunda Parte]', 'C Am7', 'Bm Em',
    '[Ponte]', 'F G Am', '[Ponte]', 'F G Am Em',
    '[Instrumental]', 'C Am7', '[Instrumental]', 'C Am7',
    '[Solo]', 'Am G F', '[Final]', 'C Am7 Bm Em',
    '[Terceira Parte]', 'C Am7 Bm Em',
  ].join('\n'));
  assert.equal(secoes.map(s => s.titulo).join('|'),
    'INTRODUÇÃO|VERSO|PONTE|PONTE|INSTRUMENTAL|SOLO|FINAL');
});

test('capotraste: casas transpoem formas mantendo o tom que soa', () => {
  const html2 = html;
  const inicio = html2.indexOf('function _cifraTransporNota');
  const fim = html2.indexOf('function _cifraRenderPreview', inicio);
  assert.ok(inicio > 0 && fim > inicio);
  const ctx2 = {};
  require('node:vm').createContext(ctx2);
  const norm = html2.slice(html2.indexOf('function normStr'), html2.indexOf('function ehAcorde'));
  const parser = html2.slice(html2.indexOf('let cifraMetadados ='), html2.indexOf('\nfunction aplicarCifra()'));
  require('node:vm').runInContext(norm + '\n' + parser + '\nthis.aplicarCapo=_cifraAplicarCapo; this.parsear=parsearCifra; this.meta=()=>cifraMetadados;', ctx2);
  const base = [{ titulo: 'VERSO', conteudo: 'F  C  Dm  Bb\nF/A  C/E  Gm7  C7M(9)' }];
  assert.equal(ctx2.aplicarCapo(base, 2, 0)[0].conteudo, 'G  D  Em  C\nG/B  D/F#  Am7  D7M(9)');
  assert.equal(ctx2.aplicarCapo(base, 2, 1)[0].conteudo, 'F#  C#  D#m  B\nF#/A#  C#/F  G#m7  C#7M(9)');
  assert.equal(ctx2.aplicarCapo(base, 2, 2)[0].conteudo, base[0].conteudo);
  assert.equal(ctx2.aplicarCapo(base, 2, 3)[0].conteudo, 'E  B  C#m  A\nE/G#  B/D#  F#m7  B7M(9)');
  assert.equal(ctx2.aplicarCapo(base, 0, 2)[0].conteudo, 'Eb  Bb  Cm  Ab\nEb/G  Bb/D  Fm7  Bb7M(9)');
  ctx2.parsear(['Música', 'Cantor', 'Tom: G', 'Capotraste na 2ª casa', '[Verso]', 'F C'].join('\n'));
  assert.equal(ctx2.meta().capotraste, 2);
  assert.equal(ctx2.meta().tom, 'G');
  assert.match(html, /id="cifra-capo-select"/);
  assert.match(html, /Sem capo/);
  assert.match(html, /Casa 12/);
});

test('linhas de progressão: não empilha acorde embaixo do outro', () => {
  const { parsearCifra } = carregarParser();
  // Cada linha de letra traz poucos acordes; a seção sai em frases
  // harmônicas na sequência original, não um acorde por linha.
  const secoes = parsearCifra([
    '[Verso]',
    'A          D', 'linha de letra qualquer',
    'A/C#', 'outra linha qualquer',
    'F#m7       D', 'mais uma linha qualquer',
    'A          D', 'última linha qualquer',
    '[Refrão]',
    'A', 'D', 'E', 'A', 'D', 'E',
  ].join('\n'));
  assert.equal(secoes[0].conteudo, 'A  D  A/C#\nF#m7  D  A  D');
  // ciclo de 3 recomeçando abre linha nova, sem atravessar a frase
  assert.equal(secoes[1].conteudo, 'A  D  E\nA  D  E');
});

test('agrupamento respeita frase, parênteses e linha longa', () => {
  const { parsearCifra } = carregarParser();
  const secoes = parsearCifra([
    '[Intro] C G Am F C G Am F',
    '[Verso]', 'C Am7', 'linha qualquer', 'Bm Em', 'outra linha',
    '', 'F G', 'linha qualquer',
    '( Am G F E )',
    '[Refrão]', 'C', 'Am7', 'Bm', 'Em', 'C', 'Am7', 'Bm', 'Em',
  ].join('\n'));
  assert.equal(secoes[0].conteudo, 'C  G  Am  F\nC  G  Am  F');
  assert.equal(secoes[1].conteudo, 'C  Am7  Bm  Em\nF  G\nAm  G  F  E');
  assert.equal(secoes[2].conteudo, 'C  Am7  Bm  Em\nC  Am7  Bm  Em');
});

test('inversão indicada no título de qualquer seção e conta na dedupe', () => {
  const { parsearCifra } = carregarParser();
  const secoes = parsearCifra([
    '[Refrão]', 'E B C#m A',
    '[Refrão]', 'E B/D# C#m A',
    '[Verso]', 'C Am7 Bm Em',
    '[Ponte]', 'F/A G/B Am',
    '[Solo]', 'Am G/B F',
  ].join('\n'));
  assert.equal(secoes.map(s => s.titulo).join('|'),
    'REFRÃO|REFRÃO COM INVERSÃO|VERSO|PONTE COM INVERSÃO|SOLO FINAL COM INVERSÃO');
  assert.match(secoes[1].conteudo, /B\/D#/);
});
