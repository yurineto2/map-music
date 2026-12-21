// 2026-12-21: Buscar tom etapa 1 — menu ⋮ abre o painel, Ouvir usa o
// microfone (aparelho ou interface escolhida no afinador), estima tom
// maior/menor com candidatos/confiança e alternativa relativa, e o
// pad só toca depois de confirmar o candidato. Sem gravar/enviar
// áudio, sem transpor a música nem salvar tom nesta etapa.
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
function asyncFn(nome) {
  const ini = html.indexOf('async function ' + nome + '(');
  assert.ok(ini >= 0, nome);
  let i = html.indexOf('{', ini), d = 0;
  for (let j = i; j < html.length; j++) {
    if (html[j] === '{') d++;
    else if (html[j] === '}' && --d === 0) return html.slice(ini, j + 1);
  }
  throw new Error(nome);
}

const NOTAS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const freqNota = (nome, oitava, cents) =>
  440 * Math.pow(2, ((oitava + 1) * 12 + NOTAS.indexOf(nome) - 69) / 12) *
  Math.pow(2, (cents || 0) / 1200);

function montar() {
  const els = {};
  const el = id => els[id] || (els[id] = {
    id, textContent: '', innerHTML: '', disabled: false, hidden: false,
    style: {}, dataset: {},
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); },
      toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); } },
    setAttribute() {},
  });
  const ctx = {
    console, Math, JSON, Number, String, Array, Object, Promise,
    notesArr: NOTAS,
    _rotuloTom: (n, menor) => n + (menor ? 'm' : ''),
    _PAD_TOM_NOTAS: NOTAS,
    padNodes: {}, _padPlayIntent: true, _padPlayIdx: 0,
    _tunerFonteEscolha: null, isViewer: false,
    _PAD_TIPOS: ['worship','shimmer','vocalair','analogwarm','cinematic','local'],
    _PAD_TIPO_ROTULOS: { worship:'Worship', shimmer:'Shimmer', vocalair:'Vocal Air',
      analogwarm:'Analog', cinematic:'Cinematic', local:'Pad Local' },
    padTipoAtual: 'worship', _padTipoInterno: false, padsLocalBancoAtual: null,
    _tiposAplicados: [], _volumesAplicados: [], _oitavasAplicadas: [],
    setPadType(t) { ctx.padTipoAtual = t; ctx._tiposAplicados.push(t); },
    atualizarVolumePads(v, prog) { ctx._volumesAplicados.push([v, prog]); },
    padsOitavaChange(o, prog) { ctx._oitavasAplicadas.push([o, prog]); },
    renderPads() {},
    iniciarPad(el) { ctx._iniciados.push(el.idx); ctx.padNodes[el.idx] = { idx: el.idx }; },
    _iniciados: [], _parados: [], _toasts: [], _fechouOutros: null,
    document: { getElementById: el, activeElement: null,
      querySelector: () => ({ idx: 2 }) },
    showToast(m) { ctx._toasts.push(m); },
    _fecharOutrosPaineis(x) { ctx._fechouOutros = x; },
    _padPlayPararOutros(manter) {
      Object.keys(ctx.padNodes).forEach(i => {
        if (parseInt(i, 10) !== manter) delete ctx.padNodes[i];
      });
    },
    async _padPlayIniciar(idx) {
      ctx._iniciados.push(idx);
      ctx.padNodes[idx] = { idx };
      return true;
    },
    pararPad(idx) { ctx._parados.push(idx); delete ctx.padNodes[idx]; },
    _padPlayAtualizarUI() {},
    cancelAnimationFrame() {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const vars = html.slice(html.indexOf('var _btAberto'),
    html.indexOf('function _btNovoHistograma'));
  const perfis = html.slice(html.indexOf('var _BT_GRAFIAS'),
    html.indexOf('function _btCorrelacao'));
  ctx.__api = vm.runInContext(vars + perfis + [
    '_btNovoHistograma', '_btMediana', '_btDescartarPendente',
    '_btConfirmarPendente', '_btAcumularNota', '_btPesoVoz', '_btRegistrarSilencio', '_btRegistrarQuadroSilencio',
    '_btFecharFrase', '_btGrafia', '_btNomeNota', '_btTrilhaTexto', '_btCorrelacao', '_btEstimativa',
    '_btProvavelAoVivo',
    '_btEl', '_btStatus', '_btFonteRotulo', '_btEsc', '_btPadTipos',
    '_btPadRotulo', '_btInicializarPad', '_btEscolherBanco',
    '_btEscolherBancoLocal', '_btVolumeMudar', '_btOitavaMudar',
    '_btEscolherFonte', '_btBancoPronto', '_btRender', '_btPararPadDaTela', '_btLimparEstado', 'abrirBuscarTom',
    'fecharBuscarTom', '_btPararMic', '_btConcluir', '_btEscolherCandidato',
    '_btPararPad', '_tunerACF',
  ].map(fn).join('\n') + '\n' + asyncFn('_btCarregarBancosLocais') +
  '\n' + asyncFn('_btVerificarFontes') +
  '\n' + asyncFn('_btIniciarPadEscolhido') +
  '\n' + asyncFn('_btTocarPad') +
  '\n;({ _btNovoHistograma, _btAcumularNota, _btEstimativa, _tunerACF,' +
  ' abrirBuscarTom, fecharBuscarTom, _btPararMic, _btConcluir,' +
  ' _btEscolherCandidato, _btTocarPad, _btPararPad,' +
  ' get estado() { return { aberto: _btAberto, ouvindo: _btOuvindo,' +
  ' candidatos: _btCandidatos, selecionado: _btSelecionado, padIdx: _btPadIdx }; },' +
  ' set hist(v) { _btHist = v; }, set stream(v) { _btStream = v; },' +
  ' set ouvindo(v) { _btOuvindo = v; } })', ctx);
  return { ctx, els, el };
}
// O retorno do runInContext acima é a API; guardar de forma simples:
function montarApi() {
  const m = montar();
  return m;
}

function cantar(api, frase, quadrosPorNota, centsFn) {
  const hist = api._btNovoHistograma();
  frase.forEach(([nome, oitava], i) => {
    for (let q = 0; q < (quadrosPorNota || 9); q++) {
      const cents = centsFn ? centsFn(i, q) : 0;
      api._btAcumularNota(hist, freqNota(nome, oitava, cents), 0.9);
    }
  });
  return hist;
}

test('melodia em D maior: D maior no topo, sexta Bm de canto', () => {
  const { ctx } = montarApi();
  const api = ctx.__api || montarApi().ctx;
  // API exposta pelo retorno guardado em __api quando presente;
  // senão as funções globais do contexto servem direto.
  const A = api._btNovoHistograma ? api : ctx;
  const hist = cantar(A, [['D',4],['F#',4],['A',4],['B',4],['A',4],['F#',4],['E',4],['D',4],['D',4]]);
  const est = A._btEstimativa(hist);
  assert.equal(est.candidatos[0].rotulo, 'D');
  assert.equal(est.candidatos[0].rotuloCompleto, 'D maior');
  assert.equal(est.candidatos[0].sexta, 'Bm');
  assert.ok(est.candidatos.every(c => !c.menor), 'nenhum candidato menor');
  assert.ok(est.candidatos[0].confianca >= 55, 'confiança ' + est.candidatos[0].confianca);
  assert.equal(est.confiancaBaixa, false);
});

test('melodia começando em Bm: D maior no topo mesmo com vibrato', () => {
  const { ctx } = montarApi();
  const A = ctx.__api || ctx;
  const hist = cantar(A,
    [['B',3],['D',4],['F#',4],['E',4],['D',4],['C#',4],['B',3],['B',3]],
    9, (i, q) => Math.sin(q / 2) * 28);
  const est = A._btEstimativa(hist);
  assert.equal(est.candidatos[0].rotuloCompleto, 'D maior');
  assert.equal(est.candidatos[0].sexta, 'Bm');
  assert.equal(est.candidatos[0].comecaSexta, true);
});

test('silêncio e poucas notas: sem candidato inventado / confiança baixa', () => {
  const { ctx } = montarApi();
  const A = ctx.__api || ctx;
  const vazio = A._btEstimativa(A._btNovoHistograma());
  assert.deepEqual(vazio.candidatos, []);
  const hist = cantar(A, [['D',4],['A',4]], 6);
  const est = A._btEstimativa(hist);
  assert.equal(est.suficiente, false);
  assert.equal(est.confiancaBaixa, true);
});

test('ruído cromático espalhado não vira confiança alta', () => {
  const { ctx } = montarApi();
  const A = ctx.__api || ctx;
  const hist = A._btNovoHistograma();
  let seed = 42;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 90; i++) {
    A._btAcumularNota(hist, 180 + rnd() * 500, 0.8);
  }
  const est = A._btEstimativa(hist);
  assert.ok(!est.candidatos.length || est.candidatos[0].confianca < 70,
    'confiança ' + (est.candidatos[0] && est.candidatos[0].confianca));
});

test('YIN existente lê voz sintética e rejeita silêncio', () => {
  const { ctx } = montarApi();
  const A = ctx.__api || ctx;
  const sr = 48000, buf = new Float32Array(8192);
  const f = freqNota('D', 4);
  for (let i = 0; i < buf.length; i++) {
    buf[i] = 0.5 * Math.sin(2 * Math.PI * f * i / sr) +
             0.2 * Math.sin(4 * Math.PI * f * i / sr);
  }
  const lida = A._tunerACF(buf, sr);
  assert.ok(Math.abs(1200 * Math.log2(lida / f)) < 15, 'lida ' + lida);
  assert.equal(A._tunerACF(new Float32Array(8192), sr), -1);
});

test('pad só toca após confirmar candidato; parar e fechar liberam', async () => {
  const { ctx, els } = montarApi();
  const A = ctx.__api || ctx;
  A.abrirBuscarTom();
  assert.equal(ctx._fechouOutros, 'buscar-tom');
  // Sem candidato, Tocar não chama o pad.
  await A._btTocarPad();
  assert.deepEqual(ctx._iniciados, []);
  const hist = cantar(A, [['D',4],['F#',4],['A',4],['B',4],['A',4],['F#',4],['E',4],['D',4]]);
  A.hist = hist;
  A._btConcluir();
  assert.equal(A.estado.selecionado.rotulo, 'D');
  assert.deepEqual(ctx._iniciados, [], 'concluir não toca sozinho');
  await A._btTocarPad();
  assert.deepEqual(ctx._iniciados, [2], 'pad em D (índice 2)');
  assert.equal(ctx._padPlayIntent, false);
  A._btPararPad();
  assert.deepEqual(ctx._parados, [2]);
  // Fechar libera o microfone.
  let parou = 0;
  A.stream = { getTracks: () => [{ stop() { parou++; } }] };
  A.fecharBuscarTom();
  assert.equal(parou, 1);
  assert.equal(A.estado.aberto, false);
});

test('visitante da sala não abre Buscar tom', () => {
  const { ctx } = montarApi();
  const A = ctx.__api || ctx;
  ctx.isViewer = true;
  A.abrirBuscarTom();
  assert.equal(A.estado.aberto, false);
  assert.ok(ctx._toasts.length >= 1);
});

test('menu, painel e proteções presentes; sem salvar/transpor na etapa', () => {
  assert.ok(html.includes('id="menu-item-buscar-tom"'));
  assert.ok(html.includes('>Buscar tom</span>'));
  assert.ok(html.includes('id="buscar-tom-overlay"'));
  assert.ok(html.includes('id="bt-btn-ouvir"'));
  assert.ok(html.includes('body.viewer-mode #menu-item-buscar-tom'));
  assert.ok(html.includes("fechar('buscar-tom'"));
  const secao = html.slice(html.indexOf('// ─── Buscar tom'),
    html.indexOf('// ── Fim Afinador'));
  assert.ok(!/localStorage|_fbBackup|salvarMusica|transpor|_markDirty/.test(secao),
    'etapa 1 não salva nem transpõe');
  assert.ok(!/MediaRecorder/.test(secao), 'sem gravar áudio');
});
