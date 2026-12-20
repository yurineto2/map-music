// 2026-12-20: Salvar grava TUDO junto da música (transposição -3, BPM,
// capo, compasso e pad nota/fonte/volume/oitava); sem Salvar é rascunho.
// Dentro de um evento, Salvar grava só o ajuste daquele evento: a
// original da biblioteca (ex.: Ré) e os outros eventos ficam intactos.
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
  const partesTela = [{ title: 'VERSO', content: 'E · A · B' }];
  const ctx = {
    console, JSON, Math, Number, String, Array, Object, Date,
    isViewer: false, bpm: 90, currentSongIndex: 0,
    _bpmRascunho: null, _capoRascunho: null, _transposicaoRascunho: null,
    _tomOriginalRascunho: null, _metroCompassoRascunho: null,
    _metroSubRascunho: null, _padVolumeRascunho: null, _padOitavaRascunho: null,
    _padTomRascunho: null, _padTipoRascunho: null, _contextoEventoId: null,
    metroBeatsPerBar: 4, metroBeatUnit: 4, metroSubdivision: 1,
    padTipoAtual: 'worship', _PAD_TIPOS: ['worship', 'shimmer', 'local'],
    _PAD_TOM_NOTAS: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
    _bibLastSig: 1, _evLastSig: 1, eventoAbertoId: null,
    songs: [{
      id: 10, name: 'Louvor', artista: 'Banda', bpm: 90, transposicao: 0,
      tomOriginal: 'D', capo: 0, metroCompasso: '4/4', metroSubdivisao: 1,
      padTom: 'D', padTipo: 'worship', padVolume: 70, padOitava: 3,
      tags: ['Adoração'], favorite: false, playCount: 2,
      parts: [{ title: 'VERSO', content: 'D · G · A' }],
    }],
    eventos: [
      { id: 100, nome: 'Culto A', musicIds: [10] },
      { id: 200, nome: 'Culto B', musicIds: [10] },
    ],
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = v; } },
    document: {
      querySelectorAll(sel) {
        if (sel !== '.song-part') return [];
        return partesTela.map(p => ({
          querySelector(q) { return { value: q === 'input' ? p.title : p.content }; },
        }));
      },
      getElementById() {
        return { innerText: '', textContent: '', style: {}, value: '',
          classList: { contains: () => false, add() {}, remove() {} } };
      },
    },
    window: {},
    _emModoShow: () => false,
    _metroBpmSeguro: v => Math.max(40, Math.min(300, Math.round(Number(v) || 120))),
    _capoSincronizarSeletor() {}, atualizarIndicador() {}, _markClean() {},
    showToast() {}, _i18n: k => k, renderBiblioteca() {},
    _contaRawSet(k, v) { ctx._storage[k] = v; },
    _fbBackupMusicas() { ctx._backupMusicas++; },
    salvarEventos() { ctx._eventosSalvos = JSON.stringify(ctx.eventos); },
    _storage: {}, _backupMusicas: 0, _eventosSalvos: null,
    _partesTela: partesTela,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const nomes = ['_musicaAtualSalva', '_eventoPorId', '_ajusteEvento',
    '_musicaComAjusteEvento', '_eventoContextoAtual', '_configBaseAtual',
    '_transposicaoValida', '_transposicaoSalva', '_transposicaoEfetiva',
    '_tomOriginalValido', '_tomOriginalSalvo', '_tomOriginalEfetivo',
    '_tomOriginalSincronizarBadge', '_metroCompassoValido',
    '_metroCompassoEfetivo', '_metroSubValida', '_metroSubEfetiva',
    '_padVolumeValido', '_padOitavaValida', '_padPrefGlobal',
    '_padVolumeEfetivo', '_padOitavaEfetiva', '_limparRascunhosMusica',
    '_capoSalvoAtual', '_capoAtual', '_padTipoValido', '_padTipoEfetivo',
    '_padTomValido', '_padTomEfetivo', 'updateStorage', 'saveSong',
    'duplicarMusica'];
  vm.runInContext(
    "var _METRO_COMPASSOS = ['2/4','3/4','4/4','5/4','6/8','7/8'];\n" +
    nomes.map(fn).join('\n'), ctx);
  return ctx;
}

function rascunhoCompleto(ctx) {
  ctx._bpmRascunho = 132; ctx._transposicaoRascunho = -3;
  ctx._tomOriginalRascunho = 'E'; ctx._capoRascunho = 2;
  ctx._metroCompassoRascunho = '6/8'; ctx._metroSubRascunho = 3;
  ctx._padTomRascunho = 'C#'; ctx._padTipoRascunho = 'shimmer';
  ctx._padVolumeRascunho = 45; ctx._padOitavaRascunho = 4;
}

test('biblioteca: -3, BPM e pad tudo salvam juntos e recarregam iguais', () => {
  const ctx = montar();
  rascunhoCompleto(ctx);
  // Antes de Salvar, o salvo continua o antigo (rascunho não persiste).
  assert.strictEqual(ctx.songs[0].transposicao, 0);
  assert.strictEqual(ctx.songs[0].bpm, 90);
  ctx.saveSong();
  const s = JSON.parse(ctx._storage.map_pro_elite_v1)[0];
  assert.deepStrictEqual(
    [s.transposicao, s.tomOriginal, s.bpm, s.capo, s.metroCompasso,
     s.metroSubdivisao, s.padTom, s.padTipo, s.padVolume, s.padOitava],
    [-3, 'E', 132, 2, '6/8', 3, 'C#', 'shimmer', 45, 4]);
  assert.strictEqual(s.parts[0].content, 'E · A · B');
  assert.strictEqual(s.name, 'Louvor'); // identidade preservada
  // Recarregar (config base sem rascunho) continua -3/BPM 132.
  assert.strictEqual(ctx._transposicaoEfetiva(), -3);
  assert.strictEqual(ctx._configBaseAtual().bpm, 132);
  assert.strictEqual(ctx._padVolumeEfetivo(), 45);
});

test('evento: Ré na biblioteca, ajuste só no evento A; B e biblioteca intactos', () => {
  const ctx = montar();
  ctx._contextoEventoId = 100;
  rascunhoCompleto(ctx);
  ctx.saveSong();
  // Biblioteca original intacta (Ré, BPM 90, sem capo).
  const orig = ctx.songs[0];
  assert.deepStrictEqual(
    [orig.transposicao, orig.tomOriginal, orig.bpm, orig.capo, orig.padTom, orig.padVolume],
    [0, 'D', 90, 0, 'D', 70]);
  assert.strictEqual(orig.parts[0].content, 'D · G · A');
  // Evento A guarda o ajuste completo; evento B não tem ajuste.
  const evA = ctx.eventos[0], evB = ctx.eventos[1];
  assert.strictEqual(evA.ajustes['10'].transposicao, -3);
  assert.strictEqual(evA.ajustes['10'].bpm, 132);
  assert.strictEqual(evA.ajustes['10'].padVolume, 45);
  assert.strictEqual(evA.ajustes['10'].parts[0].content, 'E · A · B');
  assert.strictEqual(evB.ajustes, undefined);
  assert.ok(ctx._eventosSalvos.includes('"ajustes"'), 'persistiu eventos (local+sync)');
  // Recarregar no evento A mantém; na biblioteca e no B volta o original.
  assert.strictEqual(ctx._configBaseAtual().bpm, 132);
  assert.strictEqual(ctx._transposicaoEfetiva(), -3);
  ctx._contextoEventoId = null;
  assert.strictEqual(ctx._configBaseAtual().bpm, 90);
  assert.strictEqual(ctx._transposicaoEfetiva(), 0);
  assert.strictEqual(ctx._configBaseAtual().parts[0].content, 'D · G · A');
  ctx._contextoEventoId = 200;
  assert.strictEqual(ctx._configBaseAtual().bpm, 90);
  // Backup/export (JSON) leva ajustes junto e volta igual.
  const volta = JSON.parse(JSON.stringify({ musicas: ctx.songs, eventos: ctx.eventos }));
  assert.strictEqual(volta.eventos[0].ajustes['10'].transposicao, -3);
  assert.strictEqual(volta.musicas[0].tomOriginal, 'D');
});

test('evento antigo sem ajustes usa a original; duplicar clona todos os campos', () => {
  const ctx = montar();
  ctx._contextoEventoId = 200;
  assert.strictEqual(ctx._configBaseAtual(), ctx.songs[0]);
  ctx.duplicarMusica(10);
  const copia = ctx.songs.find(s => s.name.includes('(cópia)'));
  assert.ok(copia);
  assert.deepStrictEqual(
    [copia.artista, copia.bpm, copia.tomOriginal, copia.padTom, copia.padVolume, copia.tags],
    ['Banda', 90, 'D', 'D', 70, ['Adoração']]);
  copia.parts[0].content = 'X';
  assert.strictEqual(ctx.songs[0].parts[0].content, 'D · G · A'); // sem referência compartilhada
});

test('ordenar favoritos não troca a música atual (BPM salvava na errada)', () => {
  const ctx = montar();
  ctx.songs.push({ id: 11, name: 'Outra', bpm: 80, favorite: true, parts: [] });
  ctx.currentSongIndex = 0; // Louvor (não favorita) vai para depois
  ctx.updateStorage();
  assert.strictEqual(ctx.songs[ctx.currentSongIndex].id, 10);
});

test('caminhos usam contexto: loadSong/navegar/show e biblioteca original', () => {
  assert.match(fn('loadSong'), /_contextoEventoId = showSetlistEventoId/);
  assert.match(fn('loadSong'), /_musicaComAjusteEvento\(songs\[currentSongIndex\]/);
  assert.match(fn('navegarSetlist'), /_contextoEventoId = \(showSetlist/);
  assert.match(fn('_getShowSongs'), /_musicaComAjusteEvento\(_sShow, _evShow\)/);
  assert.match(fn('saveSong'), /_evSalvar\.ajustes\[String\(_sSalvar\.id\)\]/);
  assert.match(fn('saveSong'), /if \(_evSalvar\) salvarEventos\(\); else updateStorage\(\);/);
  assert.match(fn('loadSongBiblioteca'), /limparShowEvento\(\)/);
});

test('tom: escolher Ré/Fá, exibir Tom: Ré no cantinho, evento mostra o dele', () => {
  const els = {};
  ['cifra-cabecalho', 'cifra-titulo', 'cifra-artista', 'cifra-bpm',
   'cifra-tom', 'cifra-subtitulo', 'cifra-nav-anterior', 'cifra-nav-proxima']
    .forEach(id => {
      els[id] = { id, textContent: '', innerText: '', style: {}, disabled: false,
        classList: { _s: new Set(), toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
          contains(c) { return this._s.has(c); } } };
    });
  const ctx = {
    console, Math, Number, String, Array, Object,
    document: { getElementById: id => els[id] || null },
    songs: [{ id: 10 }], currentSongIndex: 0, isViewer: false,
    _getShowSongs: () => [{ id: 10 }],
    extrairAcordes: () => [], detectarTonalidade: () => null,
    notesArr: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
    _rotuloTom: (n, menor) => n + (menor ? 'm' : ''),
  };
  vm.createContext(ctx);
  vm.runInContext(
    "var _METRO_COMPASSOS = ['4/4']; var _TOM_NOTAS = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']; var _TOM_NOMES_PT = { C:'Dó', 'C#':'Dó#', D:'Ré', 'D#':'Ré#', E:'Mi', F:'Fá', 'F#':'Fá#', G:'Sol', 'G#':'Sol#', A:'Lá', 'A#':'Lá#', B:'Si' };\n" +
    ['_transposicaoValida', '_transposicaoSalva', '_tomOriginalValido',
     '_tomOriginalSalvo', '_tomDeslocar', '_tomNomePt', '_tomAtualDeConfig',
     '_tomDetectadoRotulo', '_atualizarCabecalhoCifra'].map(fn).join('\n'), ctx);
  // Biblioteca em Ré; evento transposto +2 soa Mi, sem tocar a original.
  const biblioteca = { tomOriginal: 'D', transposicao: 0, parts: [] };
  const evento = { tomOriginal: 'D', transposicao: 2, parts: [] };
  assert.strictEqual(ctx._tomNomePt(ctx._tomAtualDeConfig(biblioteca)), 'Ré');
  assert.strictEqual(ctx._tomNomePt(ctx._tomAtualDeConfig(evento)), 'Mi');
  assert.strictEqual(ctx._tomNomePt('F'), 'Fá');
  assert.strictEqual(ctx._tomNomePt('Dm'), 'Ré menor');
  // Escolher Fá com -3 salvo guarda original Lá (Fá = Lá -3) e recarrega Fá.
  const originalGuardado = ctx._tomDeslocar('F', 3);
  assert.strictEqual(ctx._tomAtualDeConfig(
    { tomOriginal: originalGuardado, transposicao: -3, parts: [] }), 'F');
  // Cabeçalho: título, cantor embaixo, BPM ao lado, Tom: Ré no cantinho.
  ctx._atualizarCabecalhoCifra('Louvor', 'Cantor', 90, 0, 'D');
  assert.strictEqual(els['cifra-titulo'].textContent, 'Louvor');
  assert.strictEqual(els['cifra-artista'].textContent, 'Cantor');
  assert.ok(els['cifra-bpm'].textContent.includes('90 BPM'));
  assert.strictEqual(els['cifra-tom'].textContent, 'Tom: Ré');
  // Seletores ao salvar/editar e visitante recebe o tom atual.
  assert.ok(html.includes('id="_save-tom"') && html.includes('id="editar-musica-tom"'));
  assert.ok(html.includes('currentSongTomAtual: _tomAtualEfetivo()'));
  assert.match(html, /#cifra-titulo-linha \{ display: flex;/);
});
