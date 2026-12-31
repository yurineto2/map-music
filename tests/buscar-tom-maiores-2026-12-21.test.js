// 2026-12-21: Buscar tom só maiores — tônica manda, menor relativo
// nunca é candidato/pad e aparece de canto como a sexta (D maior ·
// começa na sexta Bm; E maior · sexta C#m). Precisão: nota estável
// pesa mais, final de frase (respiro/concluir) e tônica/dominante/
// terça/sexta entram no score, fora do campo maior penaliza.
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
const NOTAS = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const freqNota = (nome, oitava, cents) =>
  440 * Math.pow(2, ((oitava + 1) * 12 + NOTAS.indexOf(nome) - 69) / 12) *
  Math.pow(2, (cents || 0) / 1200);

function montar() {
  const ctx = { console, Math, notesArr: NOTAS };
  vm.createContext(ctx);
  const perfis = html.slice(html.indexOf('var _BT_GRAFIAS'),
    html.indexOf('function _btCorrelacao'));
  return vm.runInContext(perfis + [
    '_btNovoHistograma', '_btMediana', '_btDescartarPendente',
    '_btConfirmarPendente', '_btAcumularNota', '_btPesoVoz', '_btRegistrarSilencio', '_btRegistrarQuadroSilencio',
    '_btFecharFrase', '_btGrafia', '_btNomeNota', '_btTrilhaTexto', '_btCorrelacao', '_btEstimativa',
    '_btProvavelAoVivo',
  ].map(fn).join('\n') +
  '\n;({ _btNovoHistograma, _btAcumularNota, _btRegistrarSilencio,' +
  ' _btFecharFrase, _btEstimativa })', ctx);
}
// Frases separadas por respiro (silêncio) entre elas.
function cantar(A, frases, quadros, centsFn) {
  const hist = A._btNovoHistograma();
  frases.forEach(frase => {
    frase.forEach(([nome, oitava], i) => {
      for (let q = 0; q < (quadros || 8); q++) {
        A._btAcumularNota(hist, freqNota(nome, oitava,
          centsFn ? centsFn(i, q) : 0), 0.9);
      }
    });
    A._btRegistrarSilencio(hist);
  });
  return hist;
}

test('frase começando em Bm: topo é D maior, sexta Bm de canto', () => {
  const A = montar();
  const hist = cantar(A, [
    [['B',3],['D',4],['F#',4],['E',4],['D',4],['C#',4],['B',3]],
    [['B',3],['D',4],['E',4],['F#',4],['A',4],['F#',4],['E',4],['D',4]],
  ], 8, (i, q) => Math.sin(q / 2) * 26);
  const est = A._btEstimativa(hist);
  assert.equal(est.candidatos[0].rotulo, 'D');
  assert.equal(est.candidatos[0].rotuloCompleto, 'D maior');
  assert.equal(est.candidatos[0].sexta, 'Bm');
  assert.equal(est.candidatos[0].comecaSexta, true);
  assert.match(est.candidatos[0].sextaTexto, /começa na sexta Bm/);
  assert.ok(est.candidatos.every(c => !c.menor && !/m$/.test(c.rotulo)),
    'nenhum candidato menor');
});

test('frase começando em C#m: topo é E maior, sexta C#m', () => {
  const A = montar();
  const hist = cantar(A, [
    [['C#',4],['E',4],['G#',4],['F#',4],['E',4],['D#',4],['C#',4]],
    [['C#',4],['E',4],['F#',4],['G#',4],['B',4],['G#',4],['F#',4],['E',4]],
  ]);
  const est = A._btEstimativa(hist);
  assert.equal(est.candidatos[0].rotuloCompleto, 'E maior');
  assert.equal(est.candidatos[0].sexta, 'C#m');
  assert.equal(est.candidatos[0].comecaSexta, true);
});

test('melodias maiores claras: G, A, F e C no topo, sem menor', () => {
  const A = montar();
  const casos = [
    ['G', [['G',3],['B',3],['D',4],['E',4],['D',4],['B',3],['A',3],['G',3]]],
    ['A', [['A',3],['C#',4],['E',4],['F#',4],['E',4],['C#',4],['B',3],['A',3]]],
    ['F', [['F',3],['A',3],['C',4],['D',4],['C',4],['A',3],['G',3],['F',3]]],
    ['C', [['C',4],['E',4],['G',4],['A',4],['G',4],['E',4],['D',4],['C',4]]],
  ];
  for (const [tom, frase] of casos) {
    const est = A._btEstimativa(cantar(A, [frase, frase]));
    assert.equal(est.candidatos[0].rotulo, tom, tom);
    assert.ok(est.candidatos.every(c => !c.menor), tom + ' sem menor');
    assert.ok(est.candidatos[0].confianca >= 55,
      tom + ' confiança ' + est.candidatos[0].confianca);
  }
});

test('final de frase na tônica reforça; deslize e ruído não mandam', () => {
  const A = montar();
  // Mesma frase em D, com deslizes cromáticos rápidos entre notas.
  const hist = A._btNovoHistograma();
  [['D',4],['F#',4],['A',4],['B',4],['A',4],['F#',4],['E',4],['D',4]]
    .forEach(([n, o]) => {
      for (let q = 0; q < 8; q++) A._btAcumularNota(hist, freqNota(n, o), 0.9);
      A._btAcumularNota(hist, freqNota(n, o, 48), 0.9); // deslize: ignora
      A._btAcumularNota(hist, freqNota('A#', 4), 0.35); // ruído breve
    });
  A._btFecharFrase(hist);
  const est = A._btEstimativa(hist);
  assert.equal(est.candidatos[0].rotulo, 'D');
  assert.ok(hist.finais[2] > 0, 'final em D registrado');
});

test('ruído cromático: confiança baixa e teto honesto', () => {
  const A = montar();
  const hist = A._btNovoHistograma();
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 120; i++) A._btAcumularNota(hist, 170 + rnd() * 520, 0.8);
  const est = A._btEstimativa(hist);
  assert.ok(!est.candidatos.length || est.candidatos[0].confianca < 70,
    'confiança ' + (est.candidatos[0] && est.candidatos[0].confianca));
  assert.ok(est.candidatos.every(c => c.confianca <= 95));
});

test('tela: só maior no provável/candidato, sexta de canto, pad na tônica', () => {
  assert.ok(!html.includes('_BT_PERFIL_MENOR'), 'perfil menor removido');
  assert.ok(html.includes("provavel.rotuloCompleto"));
  assert.ok(html.includes('c.sextaTexto'));
  assert.ok(html.includes('começa na sexta'));
  assert.ok(html.includes("'Tocar pad em ' + _btSelecionado.rotulo"),
    'pad toca a tônica maior');
  assert.ok(html.includes('O tom é sempre o maior (tônica)'));
});
