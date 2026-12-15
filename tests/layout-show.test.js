const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');

test('A seguir no lado direito, SALA/Avisos livres à esquerda', () => {
  const alerta = html.slice(html.indexOf('#show-proxima-alerta {'), html.indexOf('#show-proxima-alerta.show'));
  assert.match(alerta, /right: max\(20px/);
  assert.match(alerta, /left: auto/);
  assert.match(html, /#show-proxima-alerta\.show \{ bottom: calc\(156px/); // acima da engrenagem
  assert.match(html, /id="frases-prontas-btn" style="[^"]*left:max\(20px/);
  assert.match(html, /#sala-fab\{position:fixed;left:16px/);
});

test('SALA vermelho dentro do Modo Show, verde fora', () => {
  assert.match(html, /body\.performance-mode #sala-fab\{border-color:rgba\(255,90,100,\.45\);background:rgba\(52,14,18,\.94\);color:#ffb3b3\}/); // vermelho no show, sem backdrop-filter (rolagem fluida)
  assert.match(html, /#sala-fab\{[^}]*color:#55d6a8/); // fora do show continua verde
  assert.match(html, /body\.performance-mode #sala-painel \.sp-titulo\{color:#ff9a9a\}/);
});

test('botões do show em cantos sem sobreposição', () => {
  // topo direito: fonte (20) e repertório abaixo dela (84)
  assert.match(html, /#perf-font-ctrl \{\s+display: none;\s+position: fixed; top: calc\(20px/);
  assert.match(html, /#perf-repertorio-btn \{\s+display:none; position:fixed; top:calc\(122px/);
  // inferior esquerdo: Avisos 24, SALA anfitrião 96
  assert.match(html, /body\.performance-mode #sala-fab\.anfitriao\{bottom:calc\(96px/);
  // inferior direito: SAIR alinhado com Salvar (--acoes-bottom), painel 90 acima
  assert.match(html, /\.perf-bottom-panel \{\s+position: fixed; bottom: calc\(90px/);
  assert.match(html, /\.mode-show-container \{\s+position: fixed !important;\s+bottom: var\(--acoes-bottom\) !important;/);
});

test('painéis do show não se sobrepõem: abrir um fecha os outros', () => {
  assert.match(html, /function _fecharPaineisShow\(exceto\)/);
  assert.match(html, /_fecharOutrosPaineis\('sala-painel'\);/);
  assert.match(html, /_fecharOutrosPaineis\('frases'\);/);
  assert.match(html, /_fecharOutrosPaineis\('repertorio'\);/);
  assert.match(html, /_fecharOutrosPaineis\('teleprompter'\);/);
});
