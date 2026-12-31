'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function helper() {
  const start = html.indexOf('window._instrumentoNome = function _instrumentoNome(v)');
  assert.notEqual(start, -1);
  const end = html.indexOf('\n  window._fb = {', start);
  const window = {};
  // eslint-disable-next-line no-new-func
  new Function('window', html.slice(start, end))(window);
  return window._instrumentoNome;
}

test('instrumento: nome sempre com inicial maiúscula, dado antigo válido', () => {
  const nome = helper();
  assert.equal(nome('guitarra'), 'Guitarra');
  assert.equal(nome('Guitarra'), 'Guitarra');
  assert.equal(nome('violao'), 'Violão');
  assert.equal(nome('violão'), 'Violão');
  assert.equal(nome('teclado'), 'Teclado');
  assert.equal(nome('  bateria  '), 'Bateria');
  assert.equal(nome('guitarra acústica'), 'Guitarra Acústica');
  assert.equal(nome(''), '');
  assert.equal(nome(null), '');
});

test('instrumento: cadastro grava com maiúscula e exibição normaliza em todo o app', () => {
  for (const v of ['Guitarra', 'Baixo', 'Teclado', 'Bateria', 'Voz', 'Violão', 'Produtor', 'Outro']) {
    assert.match(html, new RegExp('data-val="' + v + '"'), v);
  }
  assert.doesNotMatch(html, /data-val="(guitarra|baixo|teclado|bateria|voz|violao|produtor|outro)"/);
  // Salvar perfil/chat/presença normaliza o dado novo.
  assert.match(html, /publico\.instrumento = window\._instrumentoNome\(publico\.instrumento\) \|\| null;/);
  assert.match(html, /privado\.instrumento = window\._instrumentoNome\(privado\.instrumento\) \|\| null;/);
  assert.match(html, /let instrumento = window\._instrumentoNome\(msg\.instrumento\);/);
  assert.match(html, /const instrumentoSeguro = window\._instrumentoNome\(instrumento\);/);
  // Exibição: perfil, perfil público, chat, amigos e administrador.
  assert.match(html, /instEl\.textContent = inst \? _instrumentoNome\(inst\) : 'Não definido';/);
  assert.match(html, /'Instrumento: ' \+ _instrumentoNome\(u\.instrumento\)/);
  assert.match(html, /inst\.textContent = _instrumentoNome\(msg\.instrumento\);/);
  assert.match(html, /_ve\(_instrumentoNome\(u\.instrumento\) \|\| 'não informado'\)/);
  assert.match(html, /_ve\(_instrumentoNome\(a\.inst\) \|\| 'não informado'\)/);
  assert.match(html, /esc\(_instrumentoNome\(u\.instrumento\)\)/);
  // Nenhum mapa duplicado de instrumento sobrou.
  assert.doesNotMatch(html, /const instMap =/);
});
