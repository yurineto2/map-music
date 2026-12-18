// Play do pad no celular — 2026-12-18: no celular o play sai do meio
// de Salvar/Modo Show (espremido) e vira compacto na fileira
// TOM/metrônomo/CAPO; tablet/PC mantêm o central aprovado; no Show do
// celular vai pro canto inferior esquerdo. Mesmo botão, estado preservado.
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
  const trecho = html.slice(ini, html.indexOf('/* Seletor do tom do pad', ini));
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
  assert.ok(/body\.performance-mode \.btn-pad-play \{[^}]*color: #ff4d4d/.test(html),
    'play/nota vermelhos no Show');
  assert.ok(/body\.performance-mode \.btn-pad-play\.tocando \{[^}]*rgba\(255,62,62/.test(html),
    'brilho vermelho tocando');
  assert.ok(/body\.performance-mode \.btn-pad-play\.sem-pad \{[^}]*rgba\(255,62,62/.test(html),
    'sem pad vermelho forte no Show, sem apagar');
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

test('firme e transparente: não desliza, notas atrás aparecem, leitura fica', () => {
  assert.ok(/\.btn-pad-play \{[^}]*touch-action: none/.test(html),
    'dedo não rola a página pelo botão');
  assert.ok(html.includes('setPointerCapture'), 'captura o dedo no botão');
  assert.ok(html.includes('onpointermove="_padPlayPressMover(event)"'),
    'arrastar é detectado e não vira toque/segurar');
  assert.ok(!/\.btn-pad-play:active \{[^}]*scale/.test(html) &&
            !/\.toolbar-central \.btn-pad-play:active \{[^}]*scale/.test(html),
    'pressionar não encolhe nem move o botão');
  assert.ok(html.includes('rgba(18,59,44,0.42)') &&
            html.includes('rgba(59,18,18,0.30)'),
    'fundo translúcido verde (principal) e vermelho (Show)');
  assert.ok(/\.btn-pad-play \{[^}]*color: #2ee6a8/.test(html) &&
            html.includes('text-shadow: 0 1px 3px'),
    'ícone/nota legíveis sobre as notas atrás');
});

test('comportamento: celular principal vai pra fileira; Show/tablet sai da fileira', () => {
  let c = montar(true, false);
  c.sandbox._padPlayPosicionar();
  assert.strictEqual(c.btn.parentNode, c.toolbar, 'celular: na fileira TOM/CAPO');
  c.sandbox._padPlayPosicionar();
  assert.strictEqual(c.toolbar.filhos.length, 1, 'não duplica ao reposicionar');

  c = montar(true, true);
  c.btn.parentNode = c.toolbar;
  c.sandbox._padPlayPosicionar();
  assert.strictEqual(c.btn.parentNode, c.corpo, 'Show celular: fora da fileira (canto esquerdo via CSS)');

  c = montar(false, false);
  c.btn.parentNode = c.toolbar;
  c.sandbox._padPlayPosicionar();
  assert.strictEqual(c.btn.parentNode, c.corpo, 'tablet/PC: central aprovado');
});

test('comportamento: arrastar não toca nem abre painel; toque curto toca', () => {
  const sb = { console, setTimeout, clearTimeout,
    toggles: 0, paineis: 0 };
  sb._padPlayToggle = () => { sb.toggles++; };
  sb.abrirPads = () => { sb.paineis++; };
  vm.createContext(sb);
  const ini = html.indexOf('let _padPlayPressTimer');
  const fim = html.indexOf('let padsOitava = 3;');
  vm.runInContext(html.slice(ini, fim), sb);
  const alvo = { capturado: null,
    setPointerCapture(id) { alvo.capturado = id; } };
  // Pressiona e puxa pro lado: firme, sem tocar/abrir.
  sb._padPlayPressInicio({ button: 0, clientX: 100, clientY: 100,
    pointerId: 7, currentTarget: alvo });
  assert.strictEqual(alvo.capturado, 7, 'dedo capturado no botão');
  sb._padPlayPressMover({ clientX: 140, clientY: 100 });
  sb._padPlayPressFim();
  sb._padPlayClique({});
  assert.strictEqual(sb.toggles, 0, 'arrastar não toca/pausa');
  // Toque curto parado: toca.
  sb._padPlayPressInicio({ button: 0, clientX: 100, clientY: 100,
    pointerId: 8, currentTarget: alvo });
  sb._padPlayPressMover({ clientX: 103, clientY: 101 });
  sb._padPlayPressFim();
  sb._padPlayClique({});
  assert.strictEqual(sb.toggles, 1, 'toque curto toca/pausa');
});
