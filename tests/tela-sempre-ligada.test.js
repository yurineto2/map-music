const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('// ─── TELA SEMPRE LIGADA'),
                         html.indexOf("window.addEventListener('load'", html.indexOf('// ─── TELA SEMPRE LIGADA')));

test('tela ligada é do app aberto, não só do show/sala', () => {
  // ativa na abertura e ao entrar no app
  assert.match(html, /Tela sempre ligada enquanto o app estiver aberto e visível\.\s*ativarWakeLock\(\);/);
  assert.match(html, /function _mostrarApp\(\) \{[\s\S]*?ativarWakeLock\(\);/);
  // sair do show/sala não solta mais a tela
  assert.doesNotMatch(html, /liberarWakeLock/);
  assert.doesNotMatch(html, /_redeWakeLock/);
  // visibilidade não exige performance-mode nem sala
  assert.doesNotMatch(bloco, /performance-mode|_emSala/);
});

test('ocultar solta, voltar readquire, revogação do sistema readquire', () => {
  assert.match(bloco, /if \(_wakeLockVisivel\(\)\) ativarWakeLock\(\);\s*else _suspenderWakeLock\(\);/);
  assert.match(bloco, /window\.addEventListener\('pagehide', _suspenderWakeLock\);/);
  assert.match(bloco, /lock\.addEventListener\('release', function\(\) \{[\s\S]*?_agendarReativacaoWakeLock\(\);/);
  // pedido que resolve já oculto é solto na hora
  assert.match(bloco, /if \(!_wakeLockVisivel\(\)\) \{ lock\.release\(\)/);
});

test('implementação única, sem código morto do fallback antigo', () => {
  assert.doesNotMatch(html, /_audioWakeLock|_wakeLockTimer|_ativarTimerWakeLock|_ativarAudioWakeLock/);
  assert.equal((html.match(/function ativarWakeLock\(\)/g) || []).length, 1);
  // fallback iOS mantido: vídeo silencioso em loop, destrava no primeiro gesto
  assert.match(bloco, /_noSleepVideo\.loop = true;/);
  assert.match(bloco, /_noSleepVideo\.muted = true;/);
  assert.match(bloco, /addEventListener\('touchstart', unlock, \{ once: true \}\)/);
  // sem pedido duplicado
  assert.match(bloco, /if \(!_wakeLockVisivel\(\) \|\| _wakeLock \|\| _wakeLockPedido\) return;/);
});
