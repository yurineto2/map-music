'use strict';
// Extinção do modo claro (2026-12-21): escuro definitivo, sem toggle no
// Perfil, preferência antiga ignorada, código morto fora.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const modal = html.slice(html.indexOf('<!-- MODAL PERFIL -->'), html.indexOf('<!-- MODAL HISTÓRICO DE SHOWS -->'));

test('sem camadas claras nem toggle: só a limpeza da preferência antiga', () => {
  // Nenhuma regra CSS clara: o único theme-light é o remove da migração.
  assert.equal((html.match(/theme-light/g) || []).length, 1);
  assert.match(html, /document\.body\.classList\.remove\('theme-light'\)/);
  assert.doesNotMatch(html, /mm-modo-claro|perfil-tema|perfil-theme/);
  assert.doesNotMatch(html, /function setAppTheme\(|function _syncProfileThemeButtons\(|function _aplicarMetaTema\(/);
  assert.doesNotMatch(modal, />Aparência<|Modo escuro|Modo claro/);
  // Escuro definitivo nas metas e na primeira pintura.
  assert.match(html, /<meta name="color-scheme" content="dark">/);
  assert.match(html, /<meta name="theme-color" content="#06060c">/);
  assert.match(html, /html,body\{background:#06060c!important/);
});

test('preferência antiga salva é ignorada e limpa sem travar', () => {
  const a = html.indexOf('// ── Tema definitivo: escuro');
  const b = html.indexOf('// ── Fim Tema definitivo', a);
  assert.ok(a > 0 && b > a);
  const classes = new Set(['theme-light']);
  const removidas = [];
  const metas = {};
  const ctx = {
    document: {
      body: { classList: { remove: c => classes.delete(c) } },
      querySelector: sel => (metas[sel] = metas[sel] || { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } })
    },
    localStorage: { removeItem: k => removidas.push(k) }
  };
  vm.createContext(ctx);
  vm.runInContext(html.slice(a, b), ctx);
  assert.ok(!classes.has('theme-light'));
  assert.deepEqual(removidas, ['map_pro_theme']);
  assert.equal(metas['meta[name="theme-color"]'].attrs.content, '#06060c');
  assert.equal(metas['meta[name="color-scheme"]'].attrs.content, 'dark');
});

test('versão 1.4.16 com notas detalhadas PT/EN/ES e traduções intactas', () => {
  assert.match(html, /const APP_VERSION = '1\.4\.16';/);
  const bloco = html.slice(html.indexOf("'1.4.16': {"), html.indexOf("'1.4.15': {"));
  for (const lang of ['pt', 'en', 'es']) {
    const m = bloco.match(new RegExp(lang + ': \\[([\\s\\S]*?)\\]'));
    assert.ok(m, lang);
    assert.ok((m[1].match(/'/g) || []).length >= 8, lang + ' notas detalhadas');
  }
  assert.match(bloco, /lancadaEm: Date\.parse\('2026-12-21T18:30:00Z'\)/);
  // Dicionário i18n sem os textos mortos do toggle, resto preservado.
  const frases = JSON.parse(html.match(/var _i18nFrases = (\{.*?\});\n/s)[1]);
  assert.ok(!('Modo claro' in frases) && !('Modo escuro' in frases) && !('Aparência' in frases));
  assert.ok(Object.keys(frases).length > 1700, 'traduções preservadas');
});
