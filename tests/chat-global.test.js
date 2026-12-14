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

test('chat: modal acessível, confirmação ao excluir, erro visível', () => {
  assert.match(html, /role="dialog" aria-modal="true" aria-label="Chat Global"/);
  assert.match(html, /aria-label="Fechar chat"/);
  assert.match(html, /85dvh/);
  assert.match(bloco, /e\.key !== 'Escape' || !_chatGlobalAberto/);
  assert.match(bloco, /Apagar mensagem\?/);
  assert.doesNotMatch(html, /chat-msg-del/);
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

test('chat: pressionar abre Responder/Excluir; excluir só própria ou ADM', () => {
  assert.match(bloco, /_chatGlobalPressionarMensagem\(div, textoEl\)/);
  assert.match(bloco, /setTimeout\(function\(\) \{[\s\S]*?_chatGlobalAbrirMenu\(div, textoEl\);[\s\S]*?\}, 450\)/);
  assert.match(bloco, /createTextNode\('Responder'\)/);
  assert.match(bloco, /createTextNode\('Excluir'\)/);
  assert.match(bloco, /var podeExcluir = !!uid && \(msg\.uid === uid \|\| _chatGlobalEhAdmin\);/);
  assert.match(bloco, /if \(podeExcluir\) \{/);
  assert.match(bloco, /role', 'menu'/);
  assert.match(bloco, /e\.key !== 'Escape'[\s\S]*?_chatGlobalFecharMenu\(true\)/);
  assert.match(bloco, /contextmenu'[\s\S]*?e\.preventDefault\(\);[\s\S]*?_chatGlobalAbrirMenu/);
  // Camada _fb: dono ou ADM, nunca outro usuário comum.
  assert.match(html, /msg\.uid !== uid && !\(await _sessionEhAdmin\(\)\)/);
});

test('chat: responder citando, citação rola até a original', () => {
  assert.match(html, /id="chat-global-respondendo"/);
  assert.match(bloco, /_chatGlobalResponder\(\{ id: msg\.id, uid: msg\.uid, nome: msg\.nome, texto: msg\.texto \}\)/);
  assert.match(bloco, /if \(resposta\) msg\.resposta = resposta;/);
  assert.match(bloco, /chat-msg-citacao/);
  assert.match(bloco, /_chatGlobalIrParaOriginal\(resp\.id\)/);
  assert.match(bloco, /scrollIntoView\(\{ behavior: 'smooth', block: 'center' \}\)/);
  assert.match(bloco, /A mensagem original não está mais aqui\./);
  assert.match(html, /payload\.resposta = \{/);
  assert.match(bloco, /_chatGlobalCancelarResposta\(\);/);
});

test('chat: regras um bloco só, resposta validada, excluir dono ou ADM', () => {
  for (const r of [regras, draft]) {
    assert.equal((r.match(/match \/chat_global/g) || []).length, 1);
    const chat = r.slice(r.indexOf('match /chat_global'));
    assert.match(chat, /'resposta'/);
    assert.match(chat, /resposta\.texto\.size\(\) <= 280/);
    assert.match(chat, /allow delete: if admin\(\) \|\| \(activeAccount\(\) && resource\.data\.uid == request\.auth\.uid\);/);
    assert.doesNotMatch(chat, /allow get, list: if signedIn\(\);/);
  }
});
