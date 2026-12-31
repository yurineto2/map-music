// 2026-12-21: sair do Buscar tom (×, Escape ou outro painel) desliga
// o pad iniciado nesta tela e libera o microfone; pad iniciado fora
// continua. Sem botão Cancelar redundante; reabrir é estado limpo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function fn(nome) {
  const ini = html.indexOf('function ' + nome + '(');
  assert.ok(ini >= 0, nome);
  let i = html.indexOf('{', ini), d = 0;
  for (let j = i; j < html.length; j++) {
    if (html[j] === '{') d++;
    else if (html[j] === '}' && --d === 0) return html.slice(ini, j + 1);
  }
  throw new Error(nome);
}
function montar() {
  const els = {};
  const el = id => els[id] || (els[id] = {
    id, textContent: '', innerHTML: '', style: {}, hidden: false,
    classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); }, toggle() {} },
    setAttribute() {},
  });
  const ctx = {
    console, Math, JSON, String, Array, Object,
    document: { getElementById: el },
    padNodes: {}, _parados: [], _toasts: [],
    isViewer: false,
    showToast(m) { ctx._toasts.push(m); },
    pararPad(idx) { ctx._parados.push(idx); delete ctx.padNodes[idx]; },
    _padPlayAtualizarUI() {},
    _fecharOutrosPaineis() {},
    _btInicializarPad() {},
    _btCarregarBancosLocais() {},
    _btVerificarFontes() {},
    _btRender() {},
    cancelAnimationFrame() {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const vars = html.slice(html.indexOf('var _btAberto'),
    html.indexOf('function _btNovoHistograma'));
  ctx.__api = vm.runInContext(vars + [
    '_btNovoHistograma', '_btEl', '_btStatus', '_btPararPadDaTela',
    '_btLimparEstado', 'abrirBuscarTom', 'fecharBuscarTom', '_btPararMic',
  ].map(fn).join('\n') +
  '\n;({ abrirBuscarTom, fecharBuscarTom,' +
  ' get estado() { return { aberto: _btAberto, ouvindo: _btOuvindo,' +
  ' candidatos: _btCandidatos, selecionado: _btSelecionado,' +
  ' padIdx: _btPadIdx }; },' +
  ' set padIdx(v) { _btPadIdx = v; },' +
  ' set candidatos(v) { _btCandidatos = v; },' +
  ' set selecionado(v) { _btSelecionado = v; },' +
  ' set stream(v) { _btStream = v; },' +
  ' set ouvindo(v) { _btOuvindo = v; } })', ctx);
  return { ctx, els, A: ctx.__api };
}

test('sem Cancelar redundante; fica o × e as saídas chamam fechar', () => {
  assert.ok(!html.includes('id="bt-btn-cancelar"'));
  assert.ok(html.includes('class="bt-close" onclick="fecharBuscarTom()"'));
  // Escape e abrir outro painel também saem pelo mesmo fechar.
  assert.ok(html.includes("fechar('buscar-tom'"));
  assert.ok(html.includes('fechar = fecharBuscarTom'));
  assert.ok(html.includes('Ao fechar pelo ×, o pad desliga.'));
  assert.ok(!html.includes('Feche a tela que ele continua'));
});

test('fechar desliga o pad desta tela, libera mic e limpa o estado', () => {
  const { ctx, els, A } = montar();
  A.abrirBuscarTom();
  ctx.padNodes[2] = { idx: 2 };
  A.padIdx = 2;
  A.candidatos = [{ rotulo: 'D' }];
  A.selecionado = { rotulo: 'D' };
  els['bt-resultado'].textContent = 'D maior';
  let parouMic = 0;
  A.stream = { getTracks: () => [{ stop() { parouMic++; } }] };
  A.ouvindo = true;
  A.fecharBuscarTom();
  assert.deepEqual(ctx._parados, [2], 'pad da tela desligado');
  assert.equal(ctx.padNodes[2], undefined);
  assert.equal(parouMic, 1, 'microfone liberado');
  assert.equal(A.estado.aberto, false);
  assert.equal(A.estado.ouvindo, false);
  assert.equal(A.estado.padIdx, null);
  assert.deepEqual([...A.estado.candidatos], []);
  assert.equal(A.estado.selecionado, null);
  assert.equal(els['bt-resultado'].textContent, '—');
  // Reabrir: limpo, sem Parar de pad velho.
  A.abrirBuscarTom();
  assert.equal(A.estado.aberto, true);
  assert.equal(A.estado.padIdx, null);
  assert.deepEqual([...A.estado.candidatos], []);
  assert.equal(els['bt-resultado'].textContent, '—');
});

test('pad iniciado fora da tela não é morto ao fechar nem ao abrir', () => {
  const { ctx, A } = montar();
  ctx.padNodes[5] = { idx: 5 }; // pad da música, sem dono no Buscar tom
  A.abrirBuscarTom();
  assert.deepEqual(ctx._parados, []);
  A.fecharBuscarTom();
  assert.deepEqual(ctx._parados, [], 'pad de fora continua');
  assert.ok(ctx.padNodes[5]);
  A.abrirBuscarTom();
  assert.deepEqual(ctx._parados, []);
  assert.ok(ctx.padNodes[5]);
});
