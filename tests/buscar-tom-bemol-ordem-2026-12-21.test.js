// 2026-12-21: Buscar tom grafia por contexto + ordem por confiança.
// Relato: Bb maior saiu "A# maior 52%" abaixo de D maior 47%.
// Enarmonia depende do contexto: tônica teórica A#/D#/G# perde
// para Bb/Eb/Ab, Db vence C# pela simplicidade, F#/Gb decide pelo
// campo ouvido. Lista sempre pelo % mostrado, maior em cima.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function montar() {
  const seg = html.slice(html.indexOf('function _btNovoHistograma'),
    html.indexOf('function _btEl'));
  const ctx = { console, Math };
  vm.createContext(ctx);
  return vm.runInContext(
    "const notesArr=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];\n" +
    seg + '\n;({ _btNovoHistograma, _btEstimativa, _btGrafia, _btNomeNota,' +
    ' _btTrilhaTexto, _btProvavelAoVivo })', ctx);
}
const A = montar();
function hist(pesos, inicioPc, trilha) {
  const h = A._btNovoHistograma();
  h.pesos = pesos.slice();
  h.total = pesos.reduce((a, b) => a + b, 0);
  h.quadros = pesos.map(p => (p > 0.5 ? 10 : 0));
  h.quadrosTotal = 100; h.brutos = 100;
  h.inicioPc = inicioPc == null ? -1 : inicioPc;
  h.trilha = trilha || [];
  return h;
}
function campo(tonicaIdx, pesosGraus) {
  const p = Array(12).fill(0.2);
  [0, 2, 4, 5, 7, 9, 11].forEach((g, i) => {
    p[(tonicaIdx + g) % 12] = pesosGraus[i];
  });
  return p;
}
const FORTE = [10, 4, 6, 5, 8, 4, 3];

test('Bb maior com grafia Bb e sexta Gm, nunca A# maior', () => {
  const est = A._btEstimativa(hist(campo(10, FORTE), 10));
  assert.equal(est.candidatos[0].rotuloCompleto, 'Bb maior');
  assert.equal(est.candidatos[0].sextaTexto, 'sexta Gm');
  assert.equal(est.candidatos[0].tonicaIdx, 10, 'altura do pad intacta');
  for (const c of est.todos)
    assert.ok(!['A#', 'D#', 'G#', 'C#'].includes(c.tonica),
      'tônica teórica/simples errada: ' + c.rotuloCompleto);
});

test('grafias das 12 maiores e sextas coerentes', () => {
  const esperado = {
    0: ['C', 'Am'], 1: ['Db', 'Bbm'], 2: ['D', 'Bm'], 3: ['Eb', 'Cm'],
    4: ['E', 'C#m'], 5: ['F', 'Dm'], 7: ['G', 'Em'], 8: ['Ab', 'Fm'],
    9: ['A', 'F#m'], 10: ['Bb', 'Gm'], 11: ['B', 'G#m'],
  };
  for (const [idx, [tonica, sexta]] of Object.entries(esperado)) {
    const g = A._btGrafia(null, Number(idx));
    assert.equal(g.tonica, tonica, 'pc ' + idx);
    assert.equal(g.sexta, sexta, 'sexta pc ' + idx);
  }
  // Campos bemóis cantados: topo com a grafia do campo.
  for (const [idx, rotulo] of [[3, 'Eb maior'], [8, 'Ab maior'],
      [1, 'Db maior'], [5, 'F maior']]) {
    const est = A._btEstimativa(hist(campo(idx, FORTE), idx));
    assert.equal(est.candidatos[0].rotuloCompleto, rotulo);
  }
  // Começando na sexta bemol: Eb começa em Cm, Bb começa em Gm.
  const eb = A._btEstimativa(hist(campo(3, [6, 4, 5, 5, 8, 10, 3]), 0));
  assert.equal(eb.candidatos[0].rotuloCompleto, 'Eb maior');
  assert.equal(eb.candidatos[0].sextaTexto, 'começa na sexta Cm');
});

test('F#/Gb decide pelo contexto: B natural sustenido, F natural bemol', () => {
  // Campo pc6 com B natural firme e F fraco: F# maior · D#m.
  const fsEst = A._btEstimativa(hist(campo(6, [10, 4, 5, 9, 6, 4, 1]), 6));
  const fsCand = fsEst.todos.find(c => c.tonicaIdx === 6);
  assert.equal(fsCand.rotuloCompleto, 'F# maior');
  assert.equal(fsCand.sexta, 'D#m');
  // Mesmo campo com F natural firme e B fraco: Gb maior · Ebm.
  const gbEst = A._btEstimativa(hist(campo(6, [10, 4, 5, 1, 6, 4, 9]), 6));
  assert.equal(gbEst.candidatos[0].rotuloCompleto, 'Gb maior');
  assert.equal(gbEst.candidatos[0].sextaTexto, 'sexta Ebm');
});

test('ordem sempre pela confiança mostrada, maior em cima', () => {
  // Caso do relato em espírito: score interno pode inverter com o
  // % (bônus do topo/encaixe); a lista segue o % que ele lê.
  const casos = [
    campo(10, FORTE), campo(6, [10, 4, 5, 9, 6, 4, 1]),
    campo(2, FORTE), campo(3, FORTE),
    [3, 9, 1, 7, 2, 8, 4, 6, 0.5, 5, 2.5, 1.5],
    [8, 1, 6, 2, 9, 3, 0.5, 7, 4, 1.5, 5, 2.5],
  ];
  for (const p of casos) {
    const est = A._btEstimativa(hist(p, 0));
    const confs = est.candidatos.map(c => c.confianca);
    assert.deepEqual(confs, [...confs].sort((a, b) => b - a),
      'candidatos fora de ordem: ' + confs.join(','));
    const todas = est.todos.map(c => c.confianca);
    assert.deepEqual(todas, [...todas].sort((a, b) => b - a));
  }
  // Inversão real score x %: B 84% acima de F# 81% mesmo com
  // score menor — o % maior fica em cima, como ele pediu.
  const inv = A._btEstimativa(hist(campo(6, [10, 4, 5, 9, 6, 4, 1]), 6));
  assert.ok(inv.candidatos[0].confianca >= inv.candidatos[1].confianca);
  assert.equal(inv.candidatos[0].rotuloCompleto, 'B maior');
});

test('trilha de notas firmes na grafia do contexto bemol', () => {
  const h = hist(campo(10, FORTE), 10, [10, 0, 2, 3, 5, 7, 9]);
  const est = A._btEstimativa(h);
  assert.equal(A._btTrilhaTexto(h, est.candidatos[0]),
    'Notas firmes: Bb · C · D · Eb · F · G · A');
  const hD = hist(campo(2, FORTE), 2, [2, 4, 6, 7, 9, 11, 1]);
  const estD = A._btEstimativa(hD);
  assert.equal(A._btTrilhaTexto(hD, estD.candidatos[0]),
    'Notas firmes: D · E · F# · G · A · B · C#');
});

test('pad toca a altura do pc e botão mostra a grafia escolhida', () => {
  assert.ok(html.includes('var idx = _btSelecionado.tonicaIdx;'));
  assert.ok(html.includes("_btPadNomeTocando = _btSelecionado.rotulo;"));
  assert.ok(html.includes("'Parar pad em ' + (_btPadNomeTocando"));
  assert.ok(html.includes("'Tocar pad em ' + _btSelecionado.rotulo"));
  // Preservados: 30s, sair desliga, sem Cancelar, banco do pad.
  assert.ok(html.includes('var _BT_DURACAO_MS = 30000;'));
  assert.ok(!html.includes('id="bt-btn-cancelar"'));
  assert.ok(html.includes('Ao fechar pelo ×, o pad desliga.'));
});

test('responsivo celular/tablet/PC do Buscar tom intacto', () => {
  assert.ok(html.includes('.bt-candidatos { display:grid;'));
  assert.ok(/@media[^{]*min-width:\s*760px/.test(html) ||
    html.includes('buscar-tom-overlay'));
});
