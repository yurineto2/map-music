// 2026-12-21: Buscar tom etapa precisão — só nota firme entra no
// histograma. Segmentação por mediana, gate adaptativo de voz,
// rejeição de oitava/harmônico breve, eco e ruído, histerese do
// provável ao vivo e trilha discreta das notas firmes.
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
    '_btConfirmarPendente', '_btAcumularNota', '_btPesoVoz',
    '_btRegistrarSilencio', '_btRegistrarQuadroSilencio',
    '_btFecharFrase', '_btGrafia', '_btNomeNota', '_btTrilhaTexto', '_btCorrelacao',
    '_btEstimativa', '_btProvavelAoVivo',
  ].map(fn).join('\n') +
  '\n;({ _btNovoHistograma, _btAcumularNota, _btPesoVoz,' +
  ' _btRegistrarSilencio, _btRegistrarQuadroSilencio, _btFecharFrase,' +
  ' _btTrilhaTexto, _btEstimativa, _btProvavelAoVivo })', ctx);
}
function firme(A, hist, nome, oitava, quadros, peso, centsFn) {
  let retorno = -1;
  for (let q = 0; q < (quadros || 8); q++) {
    retorno = A._btAcumularNota(hist,
      freqNota(nome, oitava, centsFn ? centsFn(q) : 0), peso || 0.9);
  }
  return retorno;
}

test('quadro errado isolado não entra: histograma e trilha só firmes', () => {
  const A = montar();
  const hist = A._btNovoHistograma();
  assert.equal(firme(A, hist, 'D', 4, 2), -1, 'dois quadros ainda não confirmam');
  assert.equal(hist.quadrosTotal, 0);
  firme(A, hist, 'D', 4, 6);
  A._btAcumularNota(hist, freqNota('A#', 4), 0.95); // erro isolado
  firme(A, hist, 'F#', 4, 8);
  A._btAcumularNota(hist, freqNota('D#', 4), 0.95);
  A._btAcumularNota(hist, freqNota('D#', 4), 0.95); // dois também não
  firme(A, hist, 'A', 4, 8);
  firme(A, hist, 'B', 4, 8);
  firme(A, hist, 'A', 4, 8);
  firme(A, hist, 'F#', 4, 8);
  firme(A, hist, 'E', 4, 8);
  firme(A, hist, 'D', 4, 8);
  A._btFecharFrase(hist);
  assert.equal(hist.pesos[NOTAS.indexOf('A#')], 0);
  assert.equal(hist.pesos[NOTAS.indexOf('D#')], 0);
  assert.equal(A._btTrilhaTexto(hist),
    'Notas firmes: D · F# · A · B · A · F# · E · D');
  assert.equal(A._btEstimativa(hist).candidatos[0].rotuloCompleto, 'D maior');
});

test('oitava e quinta harmônica breves não quebram o segmento', () => {
  const A = montar();
  const hist = A._btNovoHistograma();
  firme(A, hist, 'D', 4, 9);
  firme(A, hist, 'D', 5, 2, 0.95);  // salto de oitava breve
  firme(A, hist, 'A', 5, 2, 0.95);  // harmônico breve
  firme(A, hist, 'D', 4, 5);
  assert.equal(hist.atual.pc, NOTAS.indexOf('D'));
  assert.equal(hist.pesos[NOTAS.indexOf('A')], 0, 'harmônico fora do histograma');
  assert.deepEqual([...hist.trilha], [NOTAS.indexOf('D')]);
  // Salto de oitava sustentado confirma, sem duplicar a trilha.
  firme(A, hist, 'D', 5, 5);
  assert.equal(hist.atual.pc, NOTAS.indexOf('D'));
  assert.deepEqual([...hist.trilha], [NOTAS.indexOf('D')]);
});

test('vibrato confirma pela mediana; deslize entre notas é descartado', () => {
  const A = montar();
  const hist = A._btNovoHistograma();
  [['B',3],['D',4],['F#',4],['E',4],['D',4],['C#',4],['B',3],
   ['B',3],['D',4],['E',4],['F#',4],['A',4],['F#',4],['E',4],['D',4]]
    .forEach(([nome, oitava]) => {
      firme(A, hist, nome, oitava, 8, 0.9,
        q => Math.sin(q / 1.7) * 34);
      A._btAcumularNota(hist, freqNota(nome, oitava, 49), 0.9);
    });
  A._btFecharFrase(hist);
  const est = A._btEstimativa(hist);
  assert.equal(est.candidatos[0].rotuloCompleto, 'D maior');
  assert.match(est.candidatos[0].sextaTexto, /começa na sexta Bm/);
  assert.ok(est.candidatos.every(c => !c.menor));
});

test('gate adaptativo corta ruído e cauda de eco; silêncio tem debounce', () => {
  const A = montar();
  const hist = A._btNovoHistograma();
  for (let i = 0; i < 8; i++) A._btPesoVoz(hist, 0.012, -1);
  assert.equal(A._btPesoVoz(hist, 0.018, freqNota('D', 4)), 0,
    'abaixo do limiar do ambiente');
  assert.ok(A._btPesoVoz(hist, 0.13, freqNota('D', 4)) > 0.7,
    'voz forte passa');
  assert.equal(A._btPesoVoz(hist, 0.013, freqNota('D', 4)), 0,
    'cauda de eco abaixo do pico não conta');
  firme(A, hist, 'D', 4, 8);
  assert.equal(A._btRegistrarQuadroSilencio(hist), false);
  assert.equal(A._btRegistrarQuadroSilencio(hist), false);
  assert.ok(hist.atual, 'queda breve não fecha a frase');
  assert.equal(A._btRegistrarQuadroSilencio(hist), true);
  assert.equal(hist.atual, null);
  assert.ok(hist.finais[NOTAS.indexOf('D')] > 0, 'final de frase registrado');
});

test('eco simulado da nota anterior não muda a melodia nem a trilha', () => {
  const A = montar();
  const hist = A._btNovoHistograma();
  const frase = [['D',4],['F#',4],['A',4],['B',4],['A',4],['F#',4],['E',4],['D',4]];
  frase.forEach(([nome, oitava], i) => {
    firme(A, hist, nome, oitava, 8);
    if (i > 0) {
      const [ant, oitAnt] = frase[i - 1];
      firme(A, hist, ant, oitAnt, 1, 0.18); // eco fraco: gate de peso
      firme(A, hist, ant, oitAnt, 1, 0.8);  // eco breve: sem confirmação
      firme(A, hist, nome, oitava, 2);
    }
  });
  A._btFecharFrase(hist);
  assert.equal(A._btTrilhaTexto(hist),
    'Notas firmes: D · F# · A · B · A · F# · E · D');
  assert.equal(A._btEstimativa(hist).candidatos[0].rotulo, 'D');
});

test('histerese: provável ao vivo não balança por margem pequena', () => {
  const A = montar();
  const hist = A._btNovoHistograma();
  const cand = (idx, score) => ({
    tonicaIdx: idx, tonica: NOTAS[idx], rotulo: NOTAS[idx],
    rotuloCompleto: NOTAS[idx] + ' maior', score, confianca: 60,
    sextaTexto: 'sexta ' + NOTAS[(idx + 9) % 12] + 'm',
  });
  const est = (topo, segundo) => ({
    candidatos: [topo, segundo], todos: [topo, segundo],
  });
  assert.equal(A._btProvavelAoVivo(hist,
    est(cand(2, 0.90), cand(7, 0.80))).rotulo, 'D');
  // G ganha por pouco duas vezes: continua D.
  assert.equal(A._btProvavelAoVivo(hist,
    est(cand(7, 0.98), cand(2, 0.90))).rotulo, 'D');
  assert.equal(A._btProvavelAoVivo(hist,
    est(cand(7, 0.99), cand(2, 0.90))).rotulo, 'D');
  // Terceira leitura sustentada: troca para G.
  assert.equal(A._btProvavelAoVivo(hist,
    est(cand(7, 1.00), cand(2, 0.90))).rotulo, 'G');
  // Margem muito forte troca na hora.
  assert.equal(A._btProvavelAoVivo(hist,
    est(cand(9, 1.30), cand(7, 1.00))).rotulo, 'A');
});

test('ruído aleatório quase não confirma nota e fica sem confiança alta', () => {
  const A = montar();
  const hist = A._btNovoHistograma();
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 240; i++)
    A._btAcumularNota(hist, 150 + rnd() * 650, 0.85);
  A._btFecharFrase(hist);
  assert.ok(hist.quadrosTotal < hist.brutos * 0.35,
    'confirmados ' + hist.quadrosTotal + '/' + hist.brutos);
  const est = A._btEstimativa(hist);
  assert.ok(!est.candidatos.length || est.confiancaBaixa,
    'ruído não vira certeza');
  assert.ok(est.candidatos.every(c => c.confianca <= 95));
});

test('tela mostra trilha discreta e loop usa gate + histerese', () => {
  assert.ok(html.includes('id="bt-trilha"'));
  assert.ok(html.includes('.bt-trilha {'));
  assert.ok(html.includes('Notas firmes: '));
  assert.ok(html.includes('var pesoVoz = _btPesoVoz(_btHist, rms, freq);'));
  assert.ok(html.includes('_btRegistrarQuadroSilencio(_btHist)'));
  assert.ok(html.includes('var provavel = _btProvavelAoVivo(_btHist, estLive);'));
  assert.ok(html.includes('Só notas firmes entram na conta'));
  assert.ok(html.includes('var _BT_DURACAO_MS = 30000;'), '30s intactos');
});
