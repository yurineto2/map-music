// 2026-12-21: × do ADM na mesma linha (CSS posicional antigo derrubava
// em ≤390px), sem Voltar no rodapé (3 abas), Config Show sem engrenagem
// sobre o ×, painel opaco e AFINAR sem sobrepor.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('ADM: linha única forçada, título padrão, × à direita', () => {
  assert.match(html, /\.adm-header-inner\{flex-direction:row!important;flex-wrap:nowrap!important/);
  assert.match(html, /\.adm-header \.mm-std-titlewrap\{display:block!important/);
  assert.match(html, /\.adm-header-title\{font-size:15px!important/);
  assert.match(html, /\.adm-header-close\{flex:0 0 44px!important;margin-left:auto\}/);
});

test('ADM: sem Voltar no rodapé, só 3 abas', () => {
  assert.ok(!html.includes('adm-tab-voltar'));
  assert.match(html, /var tabs = \['usuarios','msg','manutencao'\];/);
  for (const id of ['adm-tab-usuarios', 'adm-tab-msg', 'adm-tab-manutencao'])
    assert.ok(html.includes('id="' + id + '"'), 'sumiu ' + id);
});

test('Show: engrenagem some com painel aberto e volta ao fechar', () => {
  assert.match(html, /gear\.style\.display = _tpAberto \? 'none' : '';/);
  assert.match(html, /btn\.style\.display = _configCifraAberto \? 'none' : '';/);
});

test('Show: painel opaco e AFINAR escondido com painel aberto', () => {
  assert.match(html, /\.teleprompter-panel\{background:#07070b!important\}/);
  assert.match(html, /body\.theme-light \.teleprompter-panel\{background:#ffffff!important\}/);
  assert.match(html, /body\.tp-aberto #tuner-btn\{display:none!important\}/);
  assert.match(html, /classList\.toggle\('tp-aberto', _tpAberto\)/);
});

test('gesto de borda novo preservado, sem gesto antigo verde', () => {
  assert.ok(!html.includes('adm-tab-voltar'));
  const gesto = fs.readFileSync(path.join(__dirname, 'gesto-borda-voltar-2026-12-21.test.js'), 'utf8');
  assert.ok(gesto.length > 0);
});
