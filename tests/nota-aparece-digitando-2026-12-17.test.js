// Nota aparece enquanto digita + cursor na posição real — 2026-12-17.
// Neto: digitava a nota e ela só aparecia ao dar espaço; cursor ficava
// atrás do ponto, todo doido.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function carregar() {
  const inicio = html.indexOf('function onChordInput(ta, evento) {');
  const fim = html.indexOf('// ─── TRANSPOSIÇÃO', inicio);
  assert.ok(inicio > 0 && fim > inicio);
  const ctx = {
    console, setTimeout: () => 0, clearTimeout: () => {},
    requestAnimationFrame: () => 0, // frame nunca roda: prova o síncrono
    isViewer: false, currentSongIndex: 0,
    harmonicDebounce: null, harmonicGeracao: 0, harmonicSilencio: null,
    document: { body: { classList: { contains: () => false } },
      activeElement: null, querySelectorAll: () => [] },
    _markDirty: () => {}, broadcastEstado: () => {},
    ehAcorde: (t) => /^[A-G][#b]?m?(7|9)?$/.test(t),
    extrairAcordes: () => [], mostrarHarmonic: () => {}, fecharHarmonic: () => {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext('var _cifraBroadcastTimer=null; function _cifraBroadcastAgendar(){}', ctx);
  vm.runInContext(html.slice(inicio, fim), ctx);
  return ctx;
}

function campo(ctx) {
  const esp = { innerHTML: '', _cifraValor: undefined };
  const ta = {
    value: '', selectionStart: 0, selectionEnd: 0, selectionDirection: 'none',
    style: {}, scrollHeight: 30, isConnected: true,
    parentElement: { querySelector: () => esp },
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; },
  };
  return { ta, esp };
}
function digitar(ctx, ta, texto, evento = {}) {
  const ini = ta.selectionStart, fim = ta.selectionEnd;
  ta.value = ta.value.slice(0, ini) + texto + ta.value.slice(fim);
  ta.selectionStart = ta.selectionEnd = ini + texto.length;
  ctx.onChordInput(ta, { inputType: 'insertText', data: texto, ...evento });
}

test('cada tecla aparece na hora, inclusive em composição IME', () => {
  const ctx = carregar(); const { ta, esp } = campo(ctx);
  for (const tecla of ['F', '#', 'm']) {
    digitar(ctx, ta, tecla, { isComposing: true });
    assert.equal(esp.innerHTML, ta.value, 'espelho imediato em composição: ' + ta.value);
  }
  ctx.onChordInput(ta, { inputType: 'insertText', data: null }); // compositionend
  assert.equal(esp.innerHTML, 'F#m');
});

test('espaço vira ponto e cursor cai depois do ponto, pronto p/ próxima', () => {
  const ctx = carregar(); const { ta, esp } = campo(ctx);
  digitar(ctx, ta, 'F'); digitar(ctx, ta, '#'); digitar(ctx, ta, 'm');
  digitar(ctx, ta, ' ');
  assert.equal(ta.value, 'F#m · ');
  assert.equal(ta.selectionStart, 6, 'cursor depois de ponto+espaço');
  assert.match(esp.innerHTML, /F#m <span class="cifra-ponto">•<\/span> /);
  assert.ok(esp.innerHTML.endsWith('\u200b'), 'espaço final segurado no espelho');
  digitar(ctx, ta, 'G');
  assert.equal(ta.value, 'F#m · G');
  assert.equal(ta.selectionStart, 7);
  assert.match(esp.innerHTML, /<\/span> G$/);
});

test('apagar nota e separador mantém espelho e cursor certos', () => {
  const ctx = carregar(); const { ta, esp } = campo(ctx);
  ta.value = 'F#m · G'; ta.selectionStart = ta.selectionEnd = 7;
  ta.value = 'F#m · '; ta.selectionStart = ta.selectionEnd = 6;
  ctx.onChordInput(ta, { inputType: 'deleteContentBackward' });
  assert.match(esp.innerHTML, /F#m <span/);
  const ev = { inputType: 'deleteContentBackward', preventDefault() { this.preveniu = true; } };
  ctx._cifraAntesInput(ev, ta);
  assert.equal(ev.preveniu, true);
  assert.equal(ta.value, 'F#m');
  assert.equal(ta.selectionStart, 3);
  assert.equal(esp.innerHTML, 'F#m');
});

test('editar no meio não pula cursor para trás do ponto', () => {
  const ctx = carregar(); const { ta, esp } = campo(ctx);
  ta.value = 'C · G'; ta.selectionStart = ta.selectionEnd = 1;
  digitar(ctx, ta, 'm');
  assert.equal(ta.value, 'Cm · G');
  assert.equal(ta.selectionStart, 2);
  assert.match(esp.innerHTML, /^Cm <span/);
  // Espaço digitado antes do separador existente normaliza sem salto.
  ta.value = 'C  · G'; ta.selectionStart = ta.selectionEnd = 2;
  ctx.onChordInput(ta, { inputType: 'insertText', data: ' ' });
  assert.equal(ta.value, 'C · G');
  assert.equal(ta.selectionStart, 2, 'cursor antes do ponto, onde estava');
});

test('colar e seleção mapeiam cursor/seleção para a posição real', () => {
  const ctx = carregar(); const { ta, esp } = campo(ctx);
  digitar(ctx, ta, 'Am  F', { inputType: 'insertFromPaste' });
  assert.equal(ta.value, 'Am · F');
  assert.equal(ta.selectionStart, 6);
  assert.match(esp.innerHTML, /Am <span class="cifra-ponto">•<\/span> F/);
  ta.value = 'C G'; ta.selectionStart = 2; ta.selectionEnd = 3;
  ctx.onChordInput(ta, { inputType: 'insertFromPaste', data: 'G' });
  assert.equal(ta.value, 'C · G');
  assert.deepEqual([ta.selectionStart, ta.selectionEnd], [4, 5], 'seleção segue o G');
});

test('quebra de linha e sugestão aparecem na hora; acorde normal intacto', () => {
  const ctx = carregar(); const { ta, esp } = campo(ctx);
  digitar(ctx, ta, 'C');
  digitar(ctx, ta, '\n', { inputType: 'insertLineBreak' });
  digitar(ctx, ta, 'G');
  assert.equal(esp.innerHTML, 'C\nG');
  assert.match(html, /\.chord-area \{[^}]*letter-spacing: normal; word-spacing: -0\.42em/s);
  assert.match(html, /oncompositionupdate="_cifraEspelhoSincronizar\(this\)"/);
  assert.doesNotMatch(html, /_cifraEspelhoAgendar/);
});
