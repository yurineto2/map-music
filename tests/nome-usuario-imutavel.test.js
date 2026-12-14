'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const regras = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.txt'), 'utf8');
const draft = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.draft'), 'utf8');

test('Nome fixo: campo é só Nome, somente leitura depois de cadastrado', () => {
  assert.doesNotMatch(html, /Nome \/ Banda|nameBand|yourNameBand|Seu nome ou banda/);
  assert.match(html, /id="perfil-nome-label"[^>]*>Nome<\/label>/);
  assert.match(html, /nameLabel:'Nome', yourName:'Seu nome'/);
  assert.match(html, /'perfil-nome-label':'nameLabel'/);
  // Sem a linha duplicada "Usuário @..." da trava anterior e sem
  // derivar nome do e-mail em nenhum caminho.
  assert.doesNotMatch(html, /split\('@'\)/);
  assert.doesNotMatch(html, /perfil-usuario-wrap|perfil-usuario-display/);
  assert.match(html, /id="perfil-nome-fixo-nota"[^>]*>\(não pode ser alterado\)<\/div>/);
  // Abre com o nome cadastrado (nomeUsuario; legado: nome) travado.
  assert.match(html, /const nome = perfil\.nome \|\| perfil\.nomeUsuario \|\| '';/);
  assert.match(html, /nomeInput\.readOnly = !!nome;/);
  // Salvar ignora tentativa de troca e grava igual nos dois campos.
  assert.match(html, /const nome = \(perfil\.nome \|\| perfil\.nomeUsuario/);
  assert.match(html, /perfil\.nome = nome;\s*\n\s*perfil\.nomeUsuario = nome;/);
  assert.match(html, /fbData\.nomeUsuario = perfil\.nomeUsuario;/);
});

test('Nome fixo: cliente força o cadastrado em privado e público', () => {
  assert.doesNotMatch(html, /_protegerNomeUsuario/);
  assert.match(html, /_protegerNomeFixo\(existente, destino\)/);
  assert.match(html, /const fixo = legado \|\| registrado;/);
  assert.match(html, /destino\.nome = fixo;\s*\n\s*destino\.nomeUsuario = fixo;/);
  // Legado sem nenhum define os dois iguais uma única vez.
  assert.match(html, /destino\.nome = novo;\s*\n\s*destino\.nomeUsuario = novo;/);
  // Trava dispara também quando só nome vem no salvamento.
  assert.ok((html.match(/nome !== undefined \|\| .*nomeUsuario !== undefined/g) || []).length >= 4);
  assert.match(html, /this\._protegerNomeFixo\(existente, publico\);/);
  assert.match(html, /this\._protegerNomeFixo\(existente, privado\);/);
  // Nem o ADM troca o Nome de quem já tem um cadastrado.
  assert.match(html, /Nem o ADM troca o Nome de quem já tem um cadastrado\./);
  assert.match(html, /this\._protegerNomeFixo\(await _get\('usuarios\/' \+ uid\), privado\);/);
  // Público recebe o Nome já protegido, nunca o tentado.
  assert.match(html, /dados = \{ \.\.\.dados, nome: privado\.nome, nomeUsuario: privado\.nomeUsuario \};/);
});

test('Nome fixo: administrador mostra nome em vez de e-mail', () => {
  const render = html.slice(html.indexOf('function admRenderizar'), html.indexOf('function admAbrirAcao'));
  assert.match(render, /var nome = String\(u\.nome \|\| u\.nomeUsuario \|\| 'Sem nome'\);/);
  assert.match(render, /adm-user-nome-cadastro">' \+ safe\(nome\)/);
  assert.doesNotMatch(render, /u\.email|E-mail não informado|adm-user-email/);
  const acao = html.slice(html.indexOf('function admAbrirAcao'), html.indexOf('function admFecharAcao'));
  assert.match(acao, /var nomeAdm = u\.nome \|\| u\.nomeUsuario \|\| 'Sem nome';/);
  assert.match(acao, /= nomeAdm \+ \(u\.instrumento/);
  assert.doesNotMatch(render + acao, /'@' \+/);
  assert.doesNotMatch(acao, /u\.email/);
  // Cadastro pendente também identifica pelo nome, nunca pelo e-mail.
  assert.match(html, /const nome = u\.nome \|\| u\.nomeUsuario \|\| 'Novo usuário';/);
  assert.doesNotMatch(html, /placeholder="Buscar por nome, @usuario ou e-mail\.\.\."/);
});

test('Nome fixo: regras recusam troca nos dois campos, legado define uma vez', () => {
  for (const r of [regras, draft]) {
    assert.doesNotMatch(r, /nomeUsuarioImutavel/);
    assert.match(r, /function nomeFixoImutavel\(\) \{/);
    // Com nome cadastrado, nome e nomeUsuario não mudam.
    assert.match(r, /request\.resource\.data\.nomeUsuario == resource\.data\.nomeUsuario/);
    assert.match(r, /request\.resource\.data\.nome == resource\.data\.nomeUsuario/);
    // Legado só com nome: nomeUsuario só pode nascer igual ao nome.
    assert.match(r, /request\.resource\.data\.nomeUsuario == resource\.data\.nome/);
    assert.match(r, /request\.resource\.data\.nome == resource\.data\.nome/);
    // Legado sem nenhum: os dois nascem iguais.
    assert.match(r, /request\.resource\.data\.nome == request\.resource\.data\.nomeUsuario/);
    // Trava em usuarios (dono e ADM) e perfis_publicos.
    assert.ok((r.match(/nomeFixoImutavel\(\)/g) || []).length >= 4);
    const publicos = r.slice(r.indexOf('match /perfis_publicos'));
    assert.match(publicos, /allow update: if owner\(uid\)\s*\n\s*&& nomeFixoImutavel\(\)/);
    // Reserva nomes_usuarios continua imutável.
    assert.match(r, /match \/nomes_usuarios\/\{nomeId\} \{[\s\S]*?allow update, delete: if false;/);
  }
});
