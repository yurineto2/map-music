const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');

test('visitante vê A seguir igual ao anfitrião ao passar a música (~10s)', () => {
  assert.match(html, /function _mostrarAlertaProximaNome\(nome, bpmProx, chave\)/);
  assert.match(html, /_mostrarAlertaProximaNome\(proxima\.name, proxima\.bpm/, 'anfitrião usa o mesmo alerta');
  assert.match(html, /_mostrarAlertaProximaNome\(_proximaNome, estado\.nextSongBpm/, 'visitante usa o mesmo alerta');
  assert.match(html, /_visitanteNoShow = estado\.perfMode \|\| document\.getElementById\('app-body'\)\.classList\.contains\('performance-mode'\)/);
  assert.match(html, /\}, 10000\); \/\/ notificação da próxima música por ~10 segundos/);
});

test('visitante que entra no show vê a próxima na hora', () => {
  const ativar = html.slice(html.indexOf('function _ativarModoShow()'), html.indexOf('function _desativarModoShow()'));
  assert.ok(ativar.includes('_mostrarAlertaProximaNome(window._ultimoEstadoSala.nextSongName'));
});

test('alerta legível no celular e maior no tablet, sem cobrir botões', () => {
  assert.match(html, /#show-proxima-alerta \.prox-nome \{\s+font-size: 20px/);
  assert.match(html, /@media \(min-width: 641px\) \{[\s\S]*?#show-proxima-alerta \.prox-nome \{ font-size: 25px/);
  assert.match(html, /#show-proxima-alerta\.show \{ bottom: calc\(156px/);
  assert.match(html, /#show-proxima-alerta \{[^}]*pointer-events: none/);
});
