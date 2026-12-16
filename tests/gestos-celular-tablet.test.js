'use strict';
// Defeitos cruzados 2026-12-15: celular (iPhone) não editava na aba
// principal e tablet (Android) não abria o catálogo ao pressionar a
// nota — e vice-versa funcionava. Gestos têm que valer nos dois.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const seg = html.slice(html.indexOf('var _cifraSegurando = null;'),
  html.indexOf('function onChordInput(ta)'));

test('celular: arrastar p/ direita edita com foco também no click (teclado iPhone)', () => {
  // focus() no pointerup não abre teclado no iOS; o click logo depois foca
  assert.match(seg, /_cifraToqueCurto = \{ ta: seg\.ta, indice: seg\.indice, em: Date\.now\(\) \};/);
  assert.match(seg, /document\.addEventListener\('click', function\(e\) \{[\s\S]*?toque\.ta\.focus\(\{ preventScroll: true \}\);/);
  // toque na área vazia não edita; índice só vale já editando
  assert.match(seg, /Toque na área vazia da seção/);
  assert.match(seg, /indice: e\.clientY < _r\.top \? 0 : \(ta\.value \|\| ''\)\.length/);
  // ações abertas: toque só fecha, não foca atrás
  assert.match(seg, /!seg\.acoesAbertas/);
});

test('tablet: long-press Android não mata o catálogo', () => {
  // pointercancel já travado (dedo parado na nota) mantém o timer
  assert.match(seg, /if \(seg\.nome && seg\.travado\) \{ seg\.canceladoSistema = true; return; \}/);
  // contextmenu do Android abre o catálogo na hora
  assert.match(seg, /if \(_cifraSegurando && _cifraSegurando\.nome\) \{[\s\S]*?_cifraSegurandoAbrir\(_cifraSegurando\);/);
  // tolerância de jitter maior, sem perder rolagem/swipe
  assert.match(seg, /Math\.abs\(dy\) > 14 && Math\.abs\(dy\) >= Math\.abs\(dx\)/);
  assert.match(seg, /Math\.hypot\(dx, dy\) > 22/);
});

test('regra do gesto intacta nos dois aparelhos', () => {
  // toque simples não edita; pressionar a nota abre o catálogo aos 450ms
  assert.match(seg, /seg\.timer = setTimeout\(function\(\) \{ _cifraSegurandoAbrir\(seg\); \}, 450\);/);
  assert.match(seg, /Date\.now\(\) - seg\.inicio < 450/);
  // show/visitante nunca edita pelo toque curto
  assert.match(seg, /if \(Date\.now\(\) - toque\.em > 700 \|\| isViewer \|\| _emModoShow\(\)\) return;/);
});
