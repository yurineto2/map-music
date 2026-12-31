const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');

test('salvar cifra é a primeira seção das configurações do show do visitante', () => {
  const tp = html.slice(html.indexOf('id="tp-content"'), html.indexOf('id="mode-show-btn"'));
  assert.ok(tp.indexOf('Salvar cifra') > -1, 'seção existe no show');
  assert.ok(tp.indexOf('Salvar cifra') < tp.indexOf('>Rolagem<'), 'antes da rolagem, sem precisar rolar o painel');
  assert.ok(tp.includes('Salvar na minha biblioteca'));
  assert.ok(tp.includes('salvar-cifra-sala-nome'), 'mostra qual cifra será copiada');
});

test('salvar cifra também no topo das configurações da cifra, acessível ao visitante fora do show', () => {
  const cc = html.slice(html.indexOf('id="cifra-config-panel"'), html.indexOf('id="cifra-config-btn"'));
  assert.ok(cc.indexOf('Salvar cifra') > -1 && cc.indexOf('Salvar cifra') < cc.indexOf('Letra da cifra'));
  assert.ok(!html.includes('body.viewer-mode #cifra-config-wrap { display: none; }'), 'engrenagem não some para o visitante');
  assert.ok(html.includes('body.viewer-mode .btn-save-vitro { display: none; }'), 'salvar música própria continua oculto');
});

test('painéis rolam sem cortar o fim e atualizam o botão ao abrir', () => {
  assert.match(html, /#tp-content \{[^}]*max-height: calc\(100dvh - 170px\); overflow-y:auto/);
  assert.match(html, /#cifra-config-panel \{[^}]*max-height:calc\(100dvh - 170px\); overflow-y:auto/);
  assert.match(html, /if \(_tpAberto\) \{ try \{ _salvarCifraSalaAtualizar\(\); \}/);
  assert.match(html, /if \(_configCifraAberto\) \{ try \{ _salvarCifraSalaAtualizar\(\); \}/);
});

test('só visitante vê/salva; cópia completa sem duplicar', () => {
  assert.match(html, /el\.style\.display = isViewer \? '' : 'none'/);
  assert.match(html, /function salvarCifraDaSala\(\) \{\s+if \(!isViewer\) return;/);
  for (const campo of ['artista: estado.currentSongArtista', 'bpm: estado.currentSongBpm', 'transposicao: _transposicaoValida(', 'tomOriginal: _tomOriginalValido(estado.currentSongTomOriginal)', 'padVolume: _padVolumeEfetivo()', 'tags: (estado.currentSongTags', 'parts: parts']) {
    assert.ok(html.includes(campo), campo);
  }
  assert.ok(html.includes('já está na sua biblioteca'));
  assert.ok(html.includes('salva na sua biblioteca!'));
  assert.match(html, /updateStorage\(\); \/\/ escopado na conta do visitante/);
});

test('no show, salvar cifra é vermelho elegante com letra verde', () => {
  const tp = html.slice(html.indexOf('salvar-cifra-show'), html.indexOf('>Rolagem<'));
  assert.ok(tp.includes('border:1px solid rgba(255,62,62,.55)'));
  assert.ok(tp.includes('background:rgba(255,62,62,.14)'));
  assert.ok(tp.includes('color:#7ff0c4'), 'só a letra verde');
});
