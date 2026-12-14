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

test('chat: notificação rápida (poucos segundos) com consulta enxuta por cursor', () => {
  // Aberto 3s, fechado 4s: detecção em poucos segundos, não 15-60s.
  assert.match(bloco, /var intervalo = _chatGlobalAberto \? 3000 : 4000;/);
  assert.doesNotMatch(bloco, /8000 : 60000/);
  // Depois da carga inicial, só busca o que é novo (_t >= cursor),
  // ordenado por _t; sem novidade, custo mínimo de 1 leitura/consulta.
  assert.match(bloco, /completa \? \[\] : \[\['_t', '>=', String\(_chatGlobalCursor\)\]\]/);
  assert.match(bloco, /'_t', 50, true/);
  // Dedupe por id: a última mensagem (mesmo milissegundo) não duplica
  // badge nem notificação.
  assert.match(bloco, /var novas = lista\.filter\(function\(m\) \{ return m && m\.id && !conhecidos\[String\(m\.id\)\]; \}\);/);
  assert.match(bloco, /_chatGlobalNotificarNovas\(novas, uid\);/);
  // Pausa oculto/offline sem consultar; erro com backoff, 429 recua 5 min.
  assert.match(bloco, /document\.visibilityState === 'hidden'/);
  assert.match(bloco, /navigator\.onLine === false/);
  assert.match(bloco, /falhas = status === 429 \? 10 : falhas \+ 1;/);
  assert.match(bloco, /Math\.min\(intervalo \* Math\.pow\(2, Math\.min\(falhas, 7\)\), 300000\)/);
  // Latência da rede não soma ao intervalo.
  assert.match(bloco, /var espera = Math\.max\(0, intervalo - \(Date\.now\(\) - inicio\)\);/);
  assert.match(bloco, /_chatGlobalPodeUsar/);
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
  assert.match(bloco, /Chat em pausa temporária/);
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

test('chat: notificação conectada ao responder (sino, destaque, sem duplicar/própria)', () => {
  // Resposta citando você gera notificação individual com destino chat+responder.
  assert.match(bloco, /resp && resp\.uid === uid/);
  assert.match(bloco, /adicionarNotif\('chat_resposta', nome \+ ' respondeu você'/);
  assert.match(bloco, /tipo: 'chat', msgId: String\(m\.id\),\s*\n\s*responder:/);
  // Mensagem nova de outro gera aviso; própria nunca (m.uid !== uid).
  assert.match(bloco, /return m && m\.id && m\.uid !== uid &&/);
  assert.match(bloco, /adicionarNotif\('chat', titulo/);
  // Sem duplicar: ids notificados persistidos por conta.
  assert.match(bloco, /map_chat_global_notificadas_v1_' \+ uid/);
  assert.match(bloco, /jaNotificadas\.indexOf\(String\(m\.id\)\) === -1/);
  // Chat aberto não notifica; abrir marca avisos do chat como lidos.
  assert.match(bloco, /if \(_chatGlobalAberto \|\| typeof adicionarNotif !== 'function'\) return;/);
  assert.match(bloco, /_chatGlobalMarcarNotifsLidas\(\);/);
  // Toque na notificação (sino, sistema ou URL) abre chat na mensagem destacada.
  assert.match(html, /d\.tipo === 'chat' && typeof abrirChatGlobal === 'function'/);
  assert.match(html, /abrirChatGlobal\(d\.msgId \|\| '', d\.responder \|\| null\)/);
  assert.match(html, /_dest === 'chat' && typeof abrirChatGlobal === 'function'\) abrirChatGlobal\(_destMsg\)/);
  assert.match(bloco, /_chatGlobalDestaquePendente/);
  assert.match(bloco, /_chatGlobalResponder\(resp, true\)/);
  assert.match(bloco, /dados\.type === 'ABRIR_CHAT'/);
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.match(sw, /postMessage\(\{ type: 'ABRIR_CHAT'/);
  assert.match(bloco, /destino=chat&msg=/);
});

test('chat: letras magrinhas estilo WhatsApp, bolhas compactas', () => {
  assert.match(html, /\.chat-msg-texto \{[^}]*padding: 6px 9px; font-size: 14px; font-weight: 400;[^}]*line-height: 1\.35;/s);
  assert.match(html, /\.chat-msg-nome \{\s*font-size: 12px; font-weight: 600;/);
  assert.match(html, /\.chat-msg-avatar \{\s*width: 30px; height: 30px; border-radius: 50%;/);
  assert.match(html, /\.chat-msg-citacao-nome \{ display: block; font-size: 11px; font-weight: 600;/);
  assert.doesNotMatch(html, /\.chat-msg-texto \{[^}]*font-weight: (700|800|900)/s);
});

test('chat: limite diário profissional, histórico preservado, pausa e retomada', () => {
  // Aviso tranquilo e profissional, sem parecer erro quebrado.
  assert.match(bloco, /_chatGlobalStatus\('Chat em pausa temporária', 'limite',/);
  assert.match(bloco, /O limite diário de mensagens foi atingido\. O histórico continua visível e o serviço volta automaticamente após a renovação\. Obrigado pela compreensão\./);
  assert.match(html, /\.chat-global-status\[data-tipo="limite"\]/);
  // 429 na consulta, no envio e ao excluir cai no mesmo estado de pausa.
  assert.match(bloco, /if \(status === 429\) _chatGlobalDefinirLimiteDiario\(true\);/);
  assert.match(bloco, /\(r\.code === 'COTA' \|\| r\.status === 429\)\) _chatGlobalDefinirLimiteDiario\(true\);/);
  assert.match(bloco, /\(e\.code === 'COTA' \|\| e\.status === 429\)\) \{\s*\n\s*_chatGlobalDefinirLimiteDiario\(true\);/);
  assert.match(html, /code: status === 429 \? 'COTA'/);
  // Pausa sem consultar (não gasta cota) e tenta de novo sozinho.
  assert.match(bloco, /_chatGlobalLimiteDiario && Date\.now\(\) < _chatGlobalLimiteAte/);
  assert.match(bloco, /_chatGlobalLimiteAte = Date\.now\(\) \+ 300000;/);
  // Abrir o chat / tentar enviar não renova a espera.
  assert.match(bloco, /_chatGlobalDefinirLimiteDiario\(true, false\);/);
  // Sucesso limpa o estado e reabilita o envio.
  assert.match(bloco, /if \(_chatGlobalLimiteDiario\) _chatGlobalDefinirLimiteDiario\(false\);/);
  assert.match(bloco, /btn\.disabled = !!ativo;/);
  assert.match(html, /id="chat-global-send-btn"/);
  // Falha nunca apaga o histórico já exibido.
  assert.match(bloco, /_chatGlobalRenderMsgs\(_chatGlobalCache\);/);
  assert.doesNotMatch(bloco, /if \(!_chatGlobalCarregou\) _chatGlobalRenderMsgs\(\[\]\);\s*\n\s*\}\s*\n\s*var recuo/);
  // Envio pausado preserva texto digitado e citação.
  assert.match(bloco, /texto e resposta citados ficam intactos no campo/);
  assert.match(bloco, /Limite diário atingido\. Sua mensagem voltou para o campo/);
  // Offline e permissão têm avisos próprios, diferentes do limite.
  assert.match(bloco, /_chatGlobalStatus\('Você está sem internet', 'offline',/);
  assert.match(bloco, /_chatGlobalStatus\('Acesso ao chat não autorizado', 'permissao',/);
  assert.match(bloco, /_chatGlobalStatus\('Conexão instável com o chat', 'conexao',/);
});
