// 2026-12-21: Buscar tom em tela inteira — cabeçalho fixo com fechar,
// corpo rolando em seções, escolha do banco do pad (Pad Local com
// bancos nomeados ou bancos do aplicativo), volume/oitava, fonte
// microfone/interface, escuta de 30s com candidato provável ao vivo
// e confiança final honesta. O pad toca o banco escolhido no tom
// confirmado; banco local sem áudio avisa sem tocar.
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
const freqNota = (nome, oitava) =>
  440 * Math.pow(2, ((oitava + 1) * 12 + NOTAS.indexOf(nome) - 69) / 12);

function montar(opcoes) {
  opcoes = opcoes || {};
  const els = {};
  const el = id => els[id] || (els[id] = {
    id, textContent: '', innerHTML: '', disabled: false, hidden: false,
    value: '', style: {}, dataset: {},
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
    _PAD_TIPOS: ['worship','shimmer','vocalair','analogwarm','cinematic','local'],
    _PAD_TIPO_ROTULOS: { worship:'Worship', shimmer:'Shimmer',
      vocalair:'Vocal Air', analogwarm:'Analog', cinematic:'Cinematic',
      local:'Pad Local' },
    PADS_LOCAL_NOTAS: NOTAS.map(k => ({ key: k })),
    padNodes: {}, _padPlayIntent: true, _padPlayIdx: 0,
    padTipoAtual: 'worship', _padTipoInterno: false,
    padsLocalBancoAtual: null,
    _tunerFonteEscolha: null, isViewer: false,
    _iniciados: [], _locaisTocados: [], _tiposAplicados: [],
    _volumesAplicados: [], _oitavasAplicadas: [], _toasts: [],
    document: { getElementById: el, activeElement: null,
      querySelector(sel) {
        const m = /data-idx="(\d+)"/.exec(sel);
        return m ? { idx: parseInt(m[1], 10), dataset: { idx: m[1] } } : null;
      } },
    showToast(m) { ctx._toasts.push(m); },
    _fecharOutrosPaineis() {},
    _padPlayPararOutros(manter) {
      Object.keys(ctx.padNodes).forEach(i => {
        if (parseInt(i, 10) !== manter) delete ctx.padNodes[i];
      });
    },
    pararPad(idx) { delete ctx.padNodes[idx]; },
    _padPlayAtualizarUI() {},
    cancelAnimationFrame() {},
    setPadType(t) { ctx.padTipoAtual = t; ctx._tiposAplicados.push(t); },
    atualizarVolumePads(v, prog) { ctx._volumesAplicados.push([v, prog]); },
    padsOitavaChange(o, prog) { ctx._oitavasAplicadas.push([o, prog]); },
    renderPads() {},
    iniciarPad(elPad) {
      ctx._iniciados.push(elPad.idx);
      ctx.padNodes[elPad.idx] = { idx: elPad.idx, tipo: ctx.padTipoAtual };
    },
    async padsLocalGarantirBancoLegado() {
      return opcoes.bancos || [
        { id: 'bank_a', name: 'Igreja <Manha>' },
        { id: 'bank_b', name: 'Ambiente' },
      ];
    },
    async _padsLocalGetSample(bankId, key) {
      const amostras = opcoes.amostras || { 'bank_b:D': { name: 'D.wav' } };
      return amostras[bankId + ':' + key] || null;
    },
    async padsLocaisRenderizar() {},
    async padsLocalTocar(elLocal) {
      ctx._locaisTocados.push([ctx.padsLocalBancoAtual, elLocal.idx]);
      ctx.padNodes[elLocal.idx] = { idx: elLocal.idx, isLocal: true,
        bankId: ctx.padsLocalBancoAtual };
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const vars = html.slice(html.indexOf('var _btAberto'),
    html.indexOf('function _btNovoHistograma'));
  const perfis = html.slice(html.indexOf('var _BT_GRAFIAS'),
    html.indexOf('function _btCorrelacao'));
  ctx.__api = vm.runInContext(vars + perfis + [
    '_btNovoHistograma', '_btMediana', '_btDescartarPendente',
    '_btConfirmarPendente', '_btAcumularNota', '_btPesoVoz', '_btRegistrarSilencio', '_btRegistrarQuadroSilencio', '_btFecharFrase', '_btGrafia', '_btNomeNota', '_btTrilhaTexto', '_btCorrelacao', '_btEstimativa', '_btProvavelAoVivo',
    '_btEl', '_btStatus', '_btFonteRotulo', '_btEsc', '_btPadTipos',
    '_btPadRotulo', '_btInicializarPad', '_btEscolherBanco',
    '_btEscolherBancoLocal', '_btVolumeMudar', '_btOitavaMudar',
    '_btEscolherFonte', '_btBancoPronto', '_btRender', '_btPararPadDaTela', '_btLimparEstado', 'abrirBuscarTom',
    'fecharBuscarTom', '_btPararMic', '_btConcluir', '_btEscolherCandidato',
    '_btPararPad',
  ].map(fn).join('\n') + '\n' +
  ['_btCarregarBancosLocais', '_btVerificarFontes',
   '_btIniciarPadEscolhido', '_btTocarPad'].map(asyncFn).join('\n') +
  '\n;({ _btNovoHistograma, _btAcumularNota, _btEstimativa,' +
  ' abrirBuscarTom, fecharBuscarTom, _btConcluir, _btEscolherBanco,' +
  ' _btEscolherBancoLocal, _btVolumeMudar, _btOitavaMudar, _btTocarPad,' +
  ' _btPararPad, _btCarregarBancosLocais, _BT_DURACAO_MS,' +
  ' get estado() { return { aberto: _btAberto, padTipo: _btPadTipo,' +
  ' bancoLocal: _btPadBancoLocalId, volume: _btPadVolume,' +
  ' oitava: _btPadOitava, padIdx: _btPadIdx,' +
  ' selecionado: _btSelecionado }; },' +
  ' set hist(v) { _btHist = v; } })', ctx);
  return { ctx, els, el, A: ctx.__api };
}

function cantarD(A, quadrosPorNota) {
  const hist = A._btNovoHistograma();
  [['D',4],['F#',4],['A',4],['B',4],['A',4],['F#',4],['E',4],['D',4]]
    .forEach(([nome, oitava]) => {
      for (let q = 0; q < (quadrosPorNota || 9); q++)
        A._btAcumularNota(hist, freqNota(nome, oitava), 0.9);
    });
  return hist;
}

test('tela inteira: overlay ocupa a tela, cabeçalho fixo, corpo rola', () => {
  assert.ok(/#buscar-tom-overlay \{[^}]*align-items: stretch/.test(html));
  assert.ok(/\.bt-box \{[^}]*width: 100%; height: 100dvh/.test(html));
  assert.ok(/\.bt-head \{[^}]*flex: 0 0 auto/.test(html));
  assert.ok(/\.bt-body \{[^}]*overflow-y:auto/.test(html));
  assert.ok(/\.bt-acoes \{[^}]*flex:0 0 auto/.test(html));
  for (const id of ['bt-bancos', 'bt-bancos-locais', 'bt-volume',
      'bt-oitava-valor', 'bt-fonte-acoes', 'bt-resumo-pad'])
    assert.ok(html.includes('id="' + id + '"'), id);
  assert.ok(!html.includes('width: min(420px'), 'sem abinha de 420px');
});

test('escuta de 30s e candidato provável ao vivo no código', () => {
  const { A } = montar();
  assert.equal(A._BT_DURACAO_MS, 30000);
  assert.ok(html.includes('Ouvindo por até 30 segundos'));
  assert.ok(html.includes("provável ' + provavel.rotuloCompleto"));
  assert.ok(html.includes("'% até agora"));
  // Chance ao vivo sobe com a evidência: pouca voz < frase inteira.
  const pouca = A._btEstimativa(cantarD(A, 3));
  const inteira = A._btEstimativa(cantarD(A, 12));
  assert.ok(inteira.candidatos[0].confianca >
    pouca.candidatos[0].confianca,
    pouca.candidatos[0].confianca + ' -> ' +
    inteira.candidatos[0].confianca);
  // Confiança final honesta: nunca força 100%.
  assert.ok(inteira.candidatos[0].confianca <= 95);
});

test('banco do aplicativo escolhido toca de verdade no tom confirmado', async () => {
  const { ctx, A } = montar();
  A.abrirBuscarTom();
  await A._btCarregarBancosLocais();
  A.hist = cantarD(A);
  A._btConcluir();
  assert.equal(A.estado.selecionado.rotulo, 'D');
  A._btEscolherBanco('shimmer');
  A._btVolumeMudar(45);
  A._btOitavaMudar(1);
  await A._btTocarPad();
  assert.deepEqual(ctx._iniciados, [2], 'pad em D');
  assert.equal(ctx.padNodes[2].tipo, 'shimmer');
  assert.ok(ctx._tiposAplicados.includes('shimmer'));
  assert.ok(ctx._volumesAplicados.some(([v, prog]) => v === 45 && prog === true));
  assert.ok(ctx._oitavasAplicadas.some(([o, prog]) => o === 4 && prog === true));
});

test('Pad Local: escolhe banco nomeado e toca o áudio dele', async () => {
  const { ctx, els, A } = montar();
  A.abrirBuscarTom();
  await A._btCarregarBancosLocais();
  A._btEscolherBanco('local');
  // Nomes escapados na lista de bancos.
  assert.ok(els['bt-bancos-locais'].innerHTML.includes('Igreja &lt;Manha&gt;'));
  A._btEscolherBancoLocal('bank_b');
  A.hist = cantarD(A);
  A._btConcluir();
  await A._btTocarPad();
  assert.deepEqual(ctx._locaisTocados, [['bank_b', 2]]);
  assert.equal(ctx.padsLocalBancoAtual, 'bank_b');
  assert.equal(A.estado.padIdx, 2);
});

test('banco local sem áudio da nota: avisa e não toca', async () => {
  const { ctx, els, A } = montar();
  A.abrirBuscarTom();
  await A._btCarregarBancosLocais();
  A._btEscolherBanco('local');
  A._btEscolherBancoLocal('bank_a'); // sem D.wav
  A.hist = cantarD(A);
  A._btConcluir();
  await A._btTocarPad();
  assert.deepEqual(ctx._locaisTocados, []);
  assert.equal(A.estado.padIdx, null);
  assert.ok(els['bt-status'].textContent.includes('não tem áudio para D'),
    els['bt-status'].textContent);
});

test('sem banco local criado: estado honesto e Tocar desabilitado', async () => {
  const { els, A } = montar({ bancos: [] });
  A.abrirBuscarTom();
  await A._btCarregarBancosLocais();
  A._btEscolherBanco('local');
  A.hist = cantarD(A);
  A._btConcluir();
  assert.ok(els['bt-banco-status'].textContent
    .includes('Nenhum banco local criado'));
  assert.equal(els['bt-btn-tocar'].disabled, true);
});

test('trocar de banco com pad tocando oferece trocar e troca', async () => {
  const { ctx, els, A } = montar();
  A.abrirBuscarTom();
  await A._btCarregarBancosLocais();
  A.hist = cantarD(A);
  A._btConcluir();
  await A._btTocarPad(); // worship
  assert.equal(ctx.padNodes[2].tipo, 'worship');
  A._btEscolherBanco('cinematic');
  assert.equal(els['bt-btn-tocar'].hidden, false);
  assert.ok(els['bt-btn-tocar'].textContent.includes('Trocar pad para D'));
  await A._btTocarPad();
  assert.equal(ctx.padNodes[2].tipo, 'cinematic');
  A._btPararPad();
  assert.equal(A.estado.padIdx, null);
});
