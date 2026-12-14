const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');

test('botão flutuante SALA só para o anfitrião', () => {
  assert.match(html, /fab\.classList\.toggle\('visivel', !!isHost\)/);
  assert.match(html, /if \(!painel \|\| !isHost\) \{ if \(painel\) painel\.classList\.remove\('aberto'\); return; \}/);
  assert.ok(!html.includes("fab.classList.toggle('visivel', emSala)"));
});

test('Avisos maior, tocável e frases legíveis em vermelho', () => {
  const btn = html.match(/id="frases-toggle-btn"[\s\S]{0,500}/)[0];
  assert.ok(btn.includes('min-height:56px') && btn.includes('font-size:13px'));
  assert.ok(html.includes('min-height:54px;border-radius:12px;font-size:14px'));
  assert.ok(!html.includes("btn.style.background = 'rgba(138,92,246"), 'sem roxo no toggle');
});

test('celular mostra música atual; próxima na notificação de 10s nos dois papéis', () => {
  assert.ok(html.includes('.perf-next{display:none !important}'));
  assert.match(html, /\.perf-song-name\{max-width:none;min-width:0;font-size:14px\}/);
  const timers = html.match(/alerta\.classList\.remove\('show'\); \}, 10000\)/g) || [];
  assert.strictEqual(timers.length, 1, 'visitante 10s');
  assert.match(html, /_alertaProximaTimer = setTimeout\(function\(\) \{\s+alerta\.classList\.remove\('show'\);\s+\}, 10000\)/);
});

test('visitante salva cifra da sala na própria biblioteca sem duplicar', () => {
  assert.strictEqual((html.match(/salvar-cifra-sala-btn/g) || []).length, 2, 'show + configurações da cifra');
  assert.match(html, /el\.style\.display = isViewer \? '' : 'none'/);
  assert.match(html, /function salvarCifraDaSala\(\) \{\s+if \(!isViewer\) return;/);
  assert.ok(html.includes('já está na sua biblioteca'));
  assert.ok(html.includes('salva na sua biblioteca!'));
  assert.ok(html.includes('currentSongArtista') && html.includes('currentSongTags'));
  assert.match(html, /updateStorage\(\); \/\/ escopado na conta do visitante/);
});
