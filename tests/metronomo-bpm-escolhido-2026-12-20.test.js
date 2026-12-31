// 2026-12-20: metrônomo acompanha o BPM escolhido — escolher no
// metrônomo (+/-/TAP/busca), Salvar Alteração e reabrir mantém; BPM
// salvo (título/Editar música) abre o metrônomo naquele BPM/compasso.
// Sem Salvar descarta; evento só no evento; nada vaza da música anterior.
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
    id, innerText: '', textContent: '', value: '', disabled: false,
    style: { setProperty() {} }, dataset: {},
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); },
      toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); } },
    setAttribute() {}, focus() {}, addEventListener() {},
  });
  const partesTela = [{ title: 'VERSO', content: 'D · G · A' }];
  const ctx = {
    console, JSON, Math, Number, String, Array, Object, Date,
    setTimeout: () => 0, performance: { now: () => ctx._agora },
    _agora: 1000, tapTimes: [],
    isViewer: false, isPlaying: false, bpm: 90, currentSongIndex: 0,
    _bpmRascunho: null, _capoRascunho: null, _transposicaoRascunho: null,
    _tomOriginalRascunho: null, _metroCompassoRascunho: null,
    _metroSubRascunho: null, _padVolumeRascunho: null, _padOitavaRascunho: null,
    _padTomRascunho: null, _padTipoRascunho: null, _contextoEventoId: null,
    metroBeatsPerBar: 4, metroBeatUnit: 4, metroSubdivision: 1,
    padTipoAtual: 'worship', _PAD_TIPOS: ['worship', 'shimmer', 'local'],
    _PAD_TOM_NOTAS: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
    _bibLastSig: 1, _evLastSig: 1, eventoAbertoId: null,
    editarMusicaId: null, _editarEventoId: null, _tagsSelecionadas: [],
    _padTomEditSel: '', _padTipoEditSel: '', _tomEditSel: '',
    songs: [{
      id: 10, name: 'Louvor', artista: 'Banda', bpm: 90, transposicao: 0,
      tomOriginal: 'D', capo: 0, metroCompasso: '4/4', metroSubdivisao: 1,
      padTom: 'D', padTipo: 'worship', padVolume: 70, padOitava: 3,
      tags: [], favorite: false, playCount: 1,
      parts: [{ title: 'VERSO', content: 'D · G · A' }],
    }],
    eventos: [{ id: 100, nome: 'Culto A', musicIds: [10] }],
    localStorage: { getItem: () => null, setItem() {} },
    document: {
      querySelectorAll(sel) {
        if (sel !== '.song-part') return [];
        return partesTela.map(p => ({
          querySelector(q) { return { value: q === 'input' ? p.title : p.content }; },
        }));
      },
      getElementById: el,
    },
    window: {},
    _emModoShow: () => false,
    _capoSincronizarSeletor() {}, atualizarIndicador() {}, _markClean() {},
    _markDirty() { ctx._dirty = true; }, _dirty: false,
    showToast() {}, _i18n: k => k, broadcastEstado() {},
    _metroSyncUI() {}, _padPrefsAplicar() {}, _padPlaySincronizar() {},
    _tagEditorRender() {}, _tomSeletorRender() {}, _padTomSeletorRender() {},
    _padTipoSeletorRender() {}, _bibRenderTagBar() {}, renderBibAtivo() {},
    fecharCtxMenu() {}, fecharBpmMic() {},
    extrairAcordes: () => [], detectarTonalidade: () => null,
    notesArr: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
    _rotuloTom: (n, menor) => n + (menor ? 'm' : ''),
    _contaRawSet(k, v) { ctx._storage[k] = v; },
    _fbBackupMusicas() {},
    salvarEventos() { ctx._eventosSalvos = JSON.stringify(ctx.eventos); },
    _storage: {}, _eventosSalvos: null, _els: els,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const nomes = ['_metroBpmSeguro', '_metroAplicarBpm', '_metroTapTempo', 'adj',
    '_musicaAtualSalva', '_eventoPorId', '_ajusteEvento',
    '_musicaComAjusteEvento', '_eventoContextoAtual', '_configBaseAtual',
    '_transposicaoValida', '_transposicaoSalva', '_transposicaoEfetiva',
    '_tomOriginalValido', '_tomOriginalSalvo', '_tomOriginalEfetivo',
    '_tomDeslocar', '_tomAtualDeConfig', '_tomDetectadoRotulo',
    '_tomOriginalSincronizarBadge', '_metroCompassoValido',
    '_metroCompassoEfetivo', '_metroSubValida', '_metroSubEfetiva',
    '_padVolumeValido', '_padOitavaValida', '_padPrefGlobal',
    '_padVolumeEfetivo', '_padOitavaEfetiva', '_limparRascunhosMusica',
    '_aplicarConfigMusicaSalva', '_capoSalvoAtual', '_capoAtual',
    '_padTipoValido', '_padTipoEfetivo', '_padTomValido', '_padTomEfetivo',
    '_padTomSugerido', 'updateStorage', 'saveSong',
    'abrirEditarMusica', 'fecharEditarMusica', 'salvarEditarMusica',
    '_bpmMicAplicar'];
  vm.runInContext(
    "var _METRO_COMPASSOS = ['2/4','3/4','4/4','5/4','6/8','7/8'];\n" +
    "var _TOM_NOTAS = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];\n" +
    nomes.map(fn).join('\n'), ctx);
  return ctx;
}

test('escolher no metrônomo, Salvar Alteração e reabrir mantém o BPM', () => {
  const ctx = montar();
  ctx._aplicarConfigMusicaSalva(ctx.songs[0]);
  assert.strictEqual(ctx.bpm, 90); // abre no BPM salvo
  ctx.adj(5); ctx.adj(5); ctx.adj(-1); // 90 -> 99 pelos botões +/-
  assert.strictEqual(ctx.bpm, 99);
  assert.strictEqual(ctx._bpmRascunho, 99);
  assert.strictEqual(ctx.songs[0].bpm, 90); // rascunho não persiste sozinho
  ctx.saveSong();
  assert.strictEqual(JSON.parse(ctx._storage.map_pro_elite_v1)[0].bpm, 99);
  // Reabrir: metrônomo volta em 99, display idem.
  ctx.bpm = 77;
  ctx._aplicarConfigMusicaSalva(ctx.songs[0]);
  assert.strictEqual(ctx.bpm, 99);
  assert.strictEqual(String(ctx._els['bpm-display'].innerText), '99');
  // TAP também vira o BPM escolhido e salva.
  ctx._agora = 1000; ctx._metroTapTempo();
  ctx._agora = 1500; ctx._metroTapTempo(); // 500ms = 120 BPM
  assert.strictEqual(ctx._bpmRascunho, 120);
  ctx.saveSong();
  assert.strictEqual(ctx.songs[0].bpm, 120);
});

test('sem Salvar descarta; busca de BPM respeita o limite do metrônomo', () => {
  const ctx = montar();
  ctx._aplicarConfigMusicaSalva(ctx.songs[0]);
  ctx.adj(5);
  assert.strictEqual(ctx.bpm, 95);
  ctx._aplicarConfigMusicaSalva(ctx.songs[0]); // reabrir sem salvar
  assert.strictEqual(ctx.bpm, 90);
  assert.strictEqual(ctx._bpmRascunho, null);
  ctx._bpmMicAplicar(30, 'x'); // abaixo do mínimo: clamp 40 em tudo
  assert.strictEqual(ctx.bpm, 40);
  assert.strictEqual(ctx._bpmRascunho, 40);
  assert.strictEqual(String(ctx._els['bpm-display'].innerText), '40');
});

test('Editar música não sobrescreve o BPM escolhido no metrônomo', () => {
  const ctx = montar();
  ctx._aplicarConfigMusicaSalva(ctx.songs[0]);
  ctx._metroAplicarBpm(141); // escolhido no metrônomo, ainda rascunho
  ctx.abrirEditarMusica(10, null, 'biblioteca');
  // O formulário abre com o escolhido (141), não com o salvo antigo (90).
  assert.strictEqual(Number(ctx._els['editar-musica-bpm'].value), 141);
  ctx._els['editar-musica-bpm'].value = '145';
  ctx.salvarEditarMusica();
  assert.strictEqual(ctx.songs[0].bpm, 145);
  assert.strictEqual(ctx.bpm, 145); // metrônomo acompanha na hora
  assert.strictEqual(String(ctx._els['bpm-display'].innerText), '145');
  assert.strictEqual(ctx._bpmRascunho, null); // formulário salvo manda
  ctx.bpm = 60;
  ctx._aplicarConfigMusicaSalva(ctx.songs[0]);
  assert.strictEqual(ctx.bpm, 145);
});

test('evento: BPM escolhido salva só no evento; biblioteca abre no dela', () => {
  const ctx = montar();
  ctx._contextoEventoId = 100;
  ctx._aplicarConfigMusicaSalva(ctx._configBaseAtual());
  ctx._metroAplicarBpm(132);
  ctx.saveSong();
  assert.strictEqual(ctx.songs[0].bpm, 90);
  assert.strictEqual(ctx.eventos[0].ajustes['10'].bpm, 132);
  ctx._contextoEventoId = null;
  ctx._aplicarConfigMusicaSalva(ctx._configBaseAtual());
  assert.strictEqual(ctx.bpm, 90);
  ctx._contextoEventoId = 100;
  ctx._aplicarConfigMusicaSalva(ctx._configBaseAtual());
  assert.strictEqual(ctx.bpm, 132);
});

test('trocar de música não vaza BPM/compasso/subdivisão da anterior', () => {
  const ctx = montar();
  ctx._aplicarConfigMusicaSalva({ bpm: 132, metroCompasso: '6/8', metroSubdivisao: 3 });
  assert.deepStrictEqual([ctx.bpm, ctx.metroBeatsPerBar, ctx.metroBeatUnit, ctx.metroSubdivision],
    [132, 6, 8, 3]);
  // Próxima sem compasso/subdivisão salvos: padrão 4/4 e 1, BPM dela.
  ctx._aplicarConfigMusicaSalva({ bpm: 80 });
  assert.deepStrictEqual([ctx.bpm, ctx.metroBeatsPerBar, ctx.metroBeatUnit, ctx.metroSubdivision],
    [80, 4, 4, 1]);
  // Salvar sem escolher nada não grava o global vazado/acelerado.
  ctx.songs[0].bpm = 80; delete ctx.songs[0].metroCompasso; delete ctx.songs[0].metroSubdivisao;
  ctx.bpm = 180; ctx.metroBeatsPerBar = 6; ctx.metroBeatUnit = 8; ctx.metroSubdivision = 3;
  ctx.saveSong();
  assert.strictEqual(ctx.songs[0].bpm, 80);
  assert.strictEqual(ctx.songs[0].metroCompasso, '4/4');
  assert.strictEqual(ctx.songs[0].metroSubdivisao, 1);
});

test('aceleração gradual não vira BPM escolhido; Salvar Música sincroniza', () => {
  // Acelerar tocando é execução, não escolha: não marca rascunho.
  assert.match(fn('scheduler'), /_metroAplicarBpm\(Math\.min\(bpm \+ metroAccelStep, metroAccelTarget\), \{ rascunho: false \}\)/);
  // Música nova: BPM digitado no modal é o que o metrônomo mostra depois.
  assert.match(fn('saveSong'), /_metroAplicarBpm\(bpmSalvo, \{ rascunho: false, broadcast: false \}\)/);
});
