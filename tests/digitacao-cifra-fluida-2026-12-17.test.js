// Digitação fluida das cifras — 2026-12-17.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('tecla de acorde não reescreve campo, espelho nem altura a cada toque', () => {
  assert.match(html, /oninput="onChordInput\(this,event\)" oncompositionupdate="_cifraEspelhoSincronizar\(this\)" oncompositionend="onChordInput\(this,event\)"/);
  assert.match(html, /if \(evento && evento\.isComposing\) \{[\s\S]*?_cifraEspelhoSincronizar\(ta\);/);
  assert.match(html, /var precisaPontinhos = !evento \|\| evento\.forcarPontinhos/);
  assert.match(html, /if \(precisaPontinhos\) _cifraAplicarPontinhos\(ta\);/);
  assert.match(html, /_cifraEspelhoSincronizar\(ta\);\s+_cifraAlturaAgendar\(ta, tipo\);/);
  assert.doesNotMatch(html, /function onChordInput\(ta, evento\) \{[\s\S]{0,500}ta\.style\.height = '';/);
  assert.doesNotMatch(html, /_cifraEspelhoAgendar/); // espelho síncrono: nota na mesma tecla
  assert.match(html, /function _cifraAlturaAgendar\(ta, tipo\) \{[\s\S]*?requestAnimationFrame\(aplicar\)/);
});

test('sala recebe com debounce curto e flush ao sair do campo', () => {
  assert.match(html, /function _cifraBroadcastAgendar\(\) \{[\s\S]*?\}, 250\);/);
  assert.match(html, /document\.addEventListener\('focusout'[\s\S]*?broadcastEstado\(\);/);
});

test('editando, cursor e seleção são nativos; catálogo continua no segurar', () => {
  assert.match(html, /seg\.preveniu = !editandoEsta;/);
  assert.doesNotMatch(html, /if \(editandoEsta\) e\.preventDefault\(\);/);
  assert.match(html, /\.song-part\.editando-secao \.chord-area:focus[^\{]*\{ -webkit-user-select: text !important; user-select: text !important; \}/);
  assert.match(html, /\.cifra-wrap \.chord-area::selection \{ background: rgba\(10,158,110,\.38\);/);
  assert.match(html, /if \(!seg \|\| !seg\.nome \|\| !seg\.travado\) return;/);
  assert.match(html, /seg\.timer = setTimeout\(function\(\) \{ _cifraSegurandoAbrir\(seg\); \}, 450\);/);
});

test('toque na nota considera o espaçamento real das letras', () => {
  assert.match(html, /const espacamento = parseFloat\(estilo\.letterSpacing\);/);
  assert.match(html, /charPx = Math\.max\(1, charPx \+ espacamento\);/);
  assert.match(html, /ta\.focus\(\{ preventScroll: true \}\)/);
});
