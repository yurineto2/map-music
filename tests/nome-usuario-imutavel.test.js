'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const regras = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.txt'), 'utf8');
const draft = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.draft'), 'utf8');

test('nome de usuário: perfil exibe sem campo de edição, nome de exibição livre', () => {
  // Somente leitura no perfil, com aviso; nenhum input para o usuário.
  assert.match(html, /id="perfil-usuario-display"/);
  assert.match(html, /\(não pode ser alterado\)/);
  assert.doesNotMatch(html, /id="perfil-usuario-input"/);
  assert.match(html, /usuarioEl\.textContent = '@' \+ perfil\.nomeUsuario;/);
  // Nome / Banda continua editável e salvo como nome de exibição.
  assert.match(html, /id="perfil-nome-input"/);
  assert.match(html, /perfil\.nome = nome;/);
  // Salvar perfil não deriva nomeUsuario do nome de exibição.
  assert.doesNotMatch(html, /nomeUsuario: perfil\.nomeUsuario \|\| perfil\.nome,/);
  assert.match(html, /if \(perfil\.nomeUsuario\) fbData\.nomeUsuario = perfil\.nomeUsuario;/);
});

test('nome de usuário: cliente força o existente em privado e público', () => {
  assert.match(html, /_protegerNomeUsuario\(existente, destino\)/);
  assert.match(html, /if \(atual\) destino\.nomeUsuario = existente\.nomeUsuario;/);
  assert.match(html, /this\._protegerNomeUsuario\(existente, publico\);/);
  assert.match(html, /this\._protegerNomeUsuario\(existente, privado\);/);
  // Nem o ADM troca o nome de quem já tem um.
  assert.match(html, /Nem o ADM troca o nome de usuário de quem já tem um\./);
  assert.match(html, /this\._protegerNomeUsuario\(await _get\('usuarios\/' \+ uid\), privado\);/);
  // Público recebe o nome já protegido.
  assert.match(html, /dados = \{ \.\.\.dados, nomeUsuario: privado\.nomeUsuario \};/);
});

test('nome de usuário: regras recusam troca, legado sem nome define uma vez', () => {
  for (const r of [regras, draft]) {
    assert.match(r, /function nomeUsuarioImutavel\(\) \{/);
    assert.match(r, /request\.resource\.data\.nomeUsuario == resource\.data\.nomeUsuario/);
    // Legado sem nomeUsuario (ausente/nulo/vazio) não é prejudicado.
    assert.match(r, /!\('nomeUsuario' in resource\.data\)/);
    assert.match(r, /resource\.data\.nomeUsuario == ''/);
    // Trava em usuarios (dono e ADM) e perfis_publicos.
    assert.ok((r.match(/nomeUsuarioImutavel\(\)/g) || []).length >= 4);
    const publicos = r.slice(r.indexOf('match /perfis_publicos'));
    assert.match(publicos, /allow update: if owner\(uid\)\s*\n\s*&& nomeUsuarioImutavel\(\)/);
    // Reserva nomes_usuarios continua imutável.
    assert.match(r, /match \/nomes_usuarios\/\{nomeId\} \{[\s\S]*?allow update, delete: if false;/);
  }
});
