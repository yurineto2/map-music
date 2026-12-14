'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const regras = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.txt'), 'utf8');
const draft = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.draft'), 'utf8');
const bloco = html.slice(html.indexOf('var _chatGlobalAberto'), html.indexOf('// ── Fim Chat Global'));

test('chat: renderização sem XSS (DOM/texto, foto e hora validadas, sem onclick com id)', () => {
  assert.match(bloco, /nomeEl\.textContent = nome/);
  assert.match(bloco, /_chatGlobalFotoSegura\(msg\.foto\)/);
  assert.match(bloco, /_chatGlobalHoraSegura\(msg\)/);
  assert.match(bloco, /del\.addEventListener\('click'/);
  assert.doesNotMatch(bloco, /onclick="excluirChatGlobalMsg/);
  assert.doesNotMatch(bloco, /'<img src="' \+ foto/);
  assert.match(bloco, /a\.rel = 'noopener noreferrer'/);
});

test('chat: consulta ordenada e polling econômico por estado', () => {
  assert.match(bloco, /orderField: '_t'/);
  assert.match(bloco, /_chatGlobalAberto \? 8000 : 60000/);
  assert.match(html, /navigator\.onLine === false/);
  assert.match(bloco, /_chatGlobalPodeUsar/);
  assert.doesNotMatch(bloco, /15000, 30/);
});

test('chat: badge por conta, sem contar a própria mensagem', () => {
  assert.match(bloco, /map_chat_global_ultimo_t_v2_' \+ uid/);
  assert.match(bloco, /m\.uid !== uid && _chatGlobalT\(m\) > _chatGlobalUltimoLido/);
});

test('chat: envio com trava, conta ativa, foto enxuta e texto devolvido em falha', () => {
  assert.match(bloco, /_chatGlobalEnviando/);
  assert.match(html, /CONTA_NAO_ATIVA/);
  assert.match(html, /foto\.length <= 30000/);
  assert.match(bloco, /input\.value = texto/);
  assert.match(bloco, /_chatGlobalMotivoErro/);
  assert.match(html, /maxlength="1000"/);
});

test('chat: modal acessível, excluir tocável com confirmação, erro visível', () => {
  assert.match(html, /role="dialog" aria-modal="true" aria-label="Chat Global"/);
  assert.match(html, /aria-label="Fechar chat"/);
  assert.match(html, /85dvh/);
  assert.match(bloco, /e\.key === 'Escape' && _chatGlobalAberto/);
  assert.match(bloco, /Apagar mensagem\?/);
  assert.match(html, /\.chat-msg-del \{[^}]*width: 36px; height: 36px/);
  assert.doesNotMatch(html, /chat-global-online/);
  assert.match(bloco, /Servidor no limite diário/);
});

test('chat: regras preparadas exigem conta ativa e validam _t/hora/foto', () => {
  for (const r of [regras, draft]) {
    const chat = r.slice(r.indexOf('match /chat_global'));
    assert.match(chat, /allow get, list: if activeAccount\(\);/);
    assert.match(chat, /allow create: if activeAccount\(\)/);
    assert.match(chat, /foto\.size\(\) <= 30000/);
    assert.match(chat, /hora\.matches\('\^\[0-9\]\{2\}:\[0-9\]\{2\}\$'\)/);
    assert.match(chat, /_t\.matches\('\^\[0-9\]\{13\}\$'\)/);
  }
});
