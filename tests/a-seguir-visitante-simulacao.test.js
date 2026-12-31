// Regressão URGENTE 2026-12-14: "A seguir" não aparecia para o visitante
// ao passar a música. Causa: aplicarEstado chamava _mapNotifMostrar(),
// função inexistente — ReferenceError antes do bloco do alerta.
// Esta simulação executa o caminho real estado Wi-Fi -> visitante em
// show -> alerta, extraindo as funções do index.html com stubs de DOM.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function extrairFuncao(nome) {
  const ini = html.indexOf('function ' + nome + '(');
  assert.ok(ini >= 0, 'função não encontrada: ' + nome);
  let i = html.indexOf('{', ini);
  let profundidade = 0;
  for (let j = i; j < html.length; j++) {
    if (html[j] === '{') profundidade++;
    else if (html[j] === '}') { profundidade--; if (profundidade === 0) return html.slice(ini, j + 1); }
  }
  throw new Error('fim não encontrado: ' + nome);
}

function montarVisitante() {
  const elementos = {};
  function el(id) {
    if (!elementos[id]) {
      const classes = new Set(id === 'app-body' ? ['performance-mode', 'viewer-mode'] : []);
      elementos[id] = {
        id, innerText: '', innerHTML: '', dataset: {}, style: {}, setAttribute() {},
        classList: {
          add: (c) => classes.add(c),
          remove: (c) => classes.delete(c),
          contains: (c) => classes.has(c),
          toggle: (c, f) => { if (f) classes.add(c); else classes.delete(c); }
        },
        _classes: classes
      };
    }
    return elementos[id];
  }
  const sandbox = {
    window: {},
    document: { getElementById: el },
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    // globais do app usadas por aplicarEstado
    isViewer: true,
    syncPaused: false,
    bpm: 120,
    currentSongIndex: -1,
    songs: [],
    // stubs das dependências vizinhas
    _getPerfilLocal: () => ({ instrumento: 'violão' }),
    addPart: () => {},
    _rolagemParar: () => {},
    _prepararRolagemManualShow: () => {},
    _showRolarParaTopo: () => {},
    stopScroll: () => {},
    atualizarIndicador: () => {},
    atualizarSyncBar: () => {},
    atualizarLetreiroDrumCam: () => {},
    _salvarCifraSalaAtualizar: () => {},
    _repertorioRender: () => {},
    _emModoShow: () => true,
    // Pad por música (2026-12-18): tom/timbre do anfitrião no estado.
    _padTomValido: v => v || '', _padTipoValido: v => v || '',
    _metroCompassoValido: v => v || '', _metroSubValida: v => Number(v) || 0,
    _metroSyncUI: () => {}, _tomDeslocar: v => v || '',
    _transposicaoValida: v => Math.round(Number(v) || 0),
    _tomNomenclatura: v => v || '', metroBeatsPerBar: 4, metroBeatUnit: 4, metroSubdivision: 1,
    _padPlaySincronizar: () => {},
    _alertaProximaTimer: null,
    _alertaProximaChave: ''
  };
  sandbox.window = sandbox; // window._ultimoEstadoSala etc. no mesmo objeto
  const codigo = [
    extrairFuncao('_atualizarCabecalhoCifra'),
    extrairFuncao('_atualizarProximaShow'),
    extrairFuncao('_mostrarAlertaProximaNome'),
    extrairFuncao('aplicarEstado')
  ].join('\n');
  const fn = new Function('sandbox', 'with (sandbox) { ' + codigo + '; return { aplicarEstado }; }');
  const api = fn(sandbox);
  return { sandbox, el, aplicarEstado: api.aplicarEstado };
}

function estado(musica, proxima, bpmProx) {
  return {
    bpm: 90, transVal: 0, parts: [], perfMode: true,
    currentSongIndex: 0, currentSongName: musica, currentSongArtista: 'Artista Teste',
    setlistPos: 0, setlistTotal: 3, setlistNomes: [musica, proxima].filter(Boolean),
    nextSongName: proxima, nextSongBpm: bpmProx || null,
    onlineCount: 2, roomCode: '1234'
  };
}

test('visitante em show recebe troca de música e vê o alerta A seguir', () => {
  const v = montarVisitante();
  // Estado inicial: tocando A, a seguir B
  v.aplicarEstado(estado('Musica A', 'Musica B', 90));
  assert.strictEqual(v.el('prox-nome').innerText, 'Musica B');
  assert.strictEqual(v.el('cifra-titulo').textContent, 'Musica A');
  assert.strictEqual(v.el('cifra-artista').textContent, 'Artista Teste');
  // Anfitrião passa a música: tocando B, a seguir C — era aqui que quebrava
  v.el('show-proxima-alerta').classList.remove('show');
  v.aplicarEstado(estado('Musica B', 'Musica C', 120));
  assert.ok(v.el('show-proxima-alerta').classList.contains('show'),
    'alerta A seguir precisa aparecer para o visitante ao passar a música');
  assert.strictEqual(v.el('prox-nome').innerText, 'Musica C');
  assert.strictEqual(v.el('prox-bpm').innerText, '120 BPM');
});

test('visitante que entra no show depois da troca vê a próxima atual', () => {
  const v = montarVisitante();
  v.el('app-body').classList.remove('performance-mode');
  v.aplicarEstado(estado('Musica B', 'Musica C', 120));
  assert.ok(v.el('app-body').classList.contains('performance-mode'));
  assert.ok(v.el('show-proxima-alerta').classList.contains('show'));
  assert.strictEqual(v.el('prox-nome').innerText, 'Musica C');
});

test('nenhuma chamada a função inexistente no caminho do alerta', () => {
  assert.ok(!html.includes('_mapNotifMostrar'),
    'chamada morta _mapNotifMostrar precisa sair (função não existe)');
});
