// Play do pad no celular — 2026-12-18: no celular o play sai do meio
// de Salvar/Modo Show (espremido) e vira compacto na fileira
// TOM/metrônomo/CAPO; tablet/PC mantêm o central aprovado; no Show do
// celular volta ao centro inferior. Mesmo botão, estado preservado.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('CSS: compacto só no celular; central 64px preservado fora dele', () => {
  assert.ok(/\.btn-pad-play \{[^}]*width: 64px; height: 64px/.test(html),
    'tablet/PC: central maior aprovado intacto');
  const ini = html.indexOf('Celular: o play sai do meio');
  assert.ok(ini > 0, 'regra do celular existe');
  const trecho = html.slice(ini, ini + 900);
  assert.ok(trecho.includes('@media (max-width: 640px)'), 'breakpoint celular');
  assert.ok(/\.toolbar-central \.btn-pad-play \{[^}]*position: static/.test(trecho),
    'na fileira, sem flutuar');
  assert.ok(/width: 44px; height: 44px; flex: 0 0 44px/.test(trecho),
    'compacto com toque de 44px');
  assert.ok(trecho.includes('.pad-play-nota'), 'nota continua visível');
  assert.ok(html.includes('onpointerdown="_padPlayPressInicio(event)"') &&
            html.includes('onclick="_padPlayClique(event)"'),
    'tocar play/pausa e segurar painel preservados');
});

test('Show: play vermelho elegante; principal mantém o verde', () => {
  assert.ok(/body\.performance-mode \.btn-pad-play \{[^}]*color: #ff6b6b/.test(html),
    'play/nota vermelhos no Show');
  assert.ok(/body\.performance-mode \.btn-pad-play\.tocando \{[^}]*rgba\(255,62,62/.test(html),
    'brilho vermelho tocando');
  assert.ok(/body\.performance-mode \.btn-pad-play\.sem-pad \{[^}]*rgba\(255,90,100/.test(html),
    'sem pad vermelho apagado no Show');
  assert.ok(/\.btn-pad-play \{[^}]*color: #2ee6a8/.test(html),
    'principal verde aprovado intacto');
});

function montar(mqCelular, noShow) {
  const toolbar = { filhos: [], insertBefore(el) {
    el.parentNode = toolbar; toolbar.filhos.push(el); } };
  const corpo = { filhos: [], insertBefore(el) {
    el.parentNode = corpo; corpo.filhos.push(el); } };
  const salvar = { parentNode: corpo, nextSibling: null };
  const btn = { parentNode: corpo };
  const sandbox = {
    console,
    window: { matchMedia: () => ({ matches: mqCelular }),
      addEventListener() {} },
    document: {
      body: { classList: { contains: c => noShow && c === 'performance-mode' } },
      getElementById: id => id === 'btn-pad-play' ? btn
        : id === 'btn-save-vitro' ? salvar : null,
      querySelector: sel => sel === '.toolbar-central' ? toolbar : null,
    },
  };
  vm.createContext(sandbox);
  const ini = html.indexOf('function _padPlayPosicionar()');
  const fim = html.indexOf('function _padPlayAtualizarUI()');
  assert.ok(ini > 0 && fim > ini, 'função de posicionar existe');
  vm.runInContext(html.slice(ini, fim), sandbox);
  return { sandbox, btn, toolbar, corpo };
}

test('comportamento: celular principal vai pra fileira; Show/tablet volta ao centro', () => {
  let c = montar(true, false);
  c.sandbox._padPlayPosicionar();
  assert.strictEqual(c.btn.parentNode, c.toolbar, 'celular: na fileira TOM/CAPO');
  c.sandbox._padPlayPosicionar();
  assert.strictEqual(c.toolbar.filhos.length, 1, 'não duplica ao reposicionar');

  c = montar(true, true);
  c.btn.parentNode = c.toolbar;
  c.sandbox._padPlayPosicionar();
  assert.strictEqual(c.btn.parentNode, c.corpo, 'Show celular: centro inferior');

  c = montar(false, false);
  c.btn.parentNode = c.toolbar;
  c.sandbox._padPlayPosicionar();
  assert.strictEqual(c.btn.parentNode, c.corpo, 'tablet/PC: central aprovado');
});
