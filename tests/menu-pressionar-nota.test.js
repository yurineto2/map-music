'use strict';
// Regressão 2026-12-15: pressionar a nota selecionava o texto e abria
// o menu do sistema (copiar/colar/recortar/traduzir/selecionar tudo)
// em vez do catálogo. Regra: apertar uma vez edita/exclui a cifra da
// sessão (toque curto foca, deslizar exclui); pressionar a nota abre
// o catálogo, sem seleção nem menu — principal, importada, show e
// visitante, com rolagem preservada.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('cifra fora de edição não recebe o toque: sistema não seleciona', () => {
  assert.match(html, /body:not\(\.performance-mode\):not\(\.viewer-mode\) \.song-part \.chord-area:not\(:focus\) \{\s*pointer-events: none;/);
  // regra genérica de textarea selecionável não vence na cifra/título
  assert.match(html, /\.song-part \.chord-area, \.song-part \.part-title-input \{[^}]*-webkit-touch-callout: none !important;[^}]*-webkit-user-select: none !important;[^}]*user-select: none !important;/s);
  assert.match(html, /\.song-part \.chord-area::selection \{ background: transparent; \}/);
  // toque cai na seção e a cifra é localizada pelo ponto (como no show)
  assert.match(html, /var part = e\.target\.closest\('#notes-grid \.song-part'\);/);
  assert.match(html, /if \(part\) ta = part\.querySelector\('\.chord-area'\);/);
});

test('editando: trava aos 280ms desarma o menu antes do catálogo', () => {
  assert.match(html, /if \(editandoEsta\) e\.preventDefault\(\);/);
  const trava = html.slice(html.indexOf('seg.travaTimer = setTimeout'));
  assert.match(trava, /seg\.travado = true;/);
  assert.match(trava, /seg\.ta\.setSelectionRange\(seg\.indice, seg\.indice\);/);
  assert.match(trava, /seg\.ta\.readOnly = true; seg\.travouReadonly = true;/);
  assert.match(trava, /if \(document\.activeElement === seg\.ta\) seg\.ta\.blur\(\);/);
  assert.match(trava, /\}, 280\);/);
  // catálogo continua aos 450ms, antes do menu do sistema (~500ms)
  assert.match(html, /_cifraSegurandoAbrir\(seg\); \}, 450\);/);
  // readonly temporário sempre restaurado (abrir/mover/soltar/cancelar)
  assert.equal((html.match(/_cifraSegurandoDestravar\(seg\)/g) || []).length, 4);
  assert.match(html, /_cifraSegurandoDestravar\(_cifraSegurando\);/);
  assert.match(html, /if \(seg\.travouReadonly\) \{ seg\.ta\.readOnly = false;/);
});

test('seleção/menu do sistema barrados durante o segurar', () => {
  assert.match(html, /document\.addEventListener\('selectionchange', function\(\) \{/);
  assert.match(html, /if \(seg\.ta\.selectionStart !== seg\.ta\.selectionEnd\) \{/);
  assert.match(html, /document\.addEventListener\('touchstart', function\(e\) \{\s*if \(_cifraSegurando && _cifraSegurando\.travado\) e\.preventDefault\(\);/);
  // contextmenu na cifra: prevenido e catálogo abre na hora
  assert.match(html, /el\.classList\.contains\('chord-area'\)\) return false;/);
  assert.match(html, /if \(_cifraSegurando\) _cifraSegurandoAbrir\(_cifraSegurando\);/);
  assert.match(html, /document\.addEventListener\('selectstart', function\(e\) \{\s*if \(!_alvoEditavel\(e\)\) e\.preventDefault\(\);/);
});

test('toque curto edita, deslizar exclui, segurar fora de nota arrasta', () => {
  // toque curto (na nota ou fora dela) foca com cursor no dedo
  assert.match(html, /var hit = _acordeNaPosicao\(ta, e\.clientX, e\.clientY, !emShow && !isViewer\);/);
  assert.match(html, /if \(!hit\.nome\) return; \/\/ sem nota: só o toque curto para editar/);
  assert.match(html, /seg\.ta\.focus\(\{ preventScroll: true \}\);/);
  assert.match(html, /seg\.ta\.setSelectionRange\(seg\.indice, seg\.indice\)/);
  // segurar a nota não arrasta a seção; fora de nota, arrastar segue
  assert.match(html, /if \(hit\.nome && _partGesto && _partGesto\.part === ta\.closest\('\.song-part'\)\) \{/);
  // swipe de excluir continua vivo (gesto da seção não foi desligado)
  assert.match(html, /g\.modo = 'swipe';/);
  assert.match(html, /_partExcluir\(btnExcluir, true\);/);
  // mover >12px cancela o segurar: rolagem livre
  assert.match(html, /Math\.hypot\(e\.clientX - seg\.x, e\.clientY - seg\.y\) > 12/);
});

test('show/visitante: sem prevenir, sem editar, catálogo abre', () => {
  assert.match(html, /if \(!emShow && !isViewer\) \{\s*if \(editandoEsta\) e\.preventDefault\(\);\s*seg\.preveniu = true;\s*\}/);
  assert.match(html, /if \(seg\.preveniu && !seg\.emShow && !isViewer &&/);
  assert.match(html, /body\.performance-mode \.chord-area \{ pointer-events: none;/);
  assert.match(html, /body\.viewer-mode \.chord-area \{ pointer-events: none; \}/);
});
