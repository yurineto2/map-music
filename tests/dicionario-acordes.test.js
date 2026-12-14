'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function carregar() {
  const ini = html.indexOf('<script id="map-chord-dictionary-script">');
  const fim = html.indexOf('</script>', ini);
  assert.ok(ini > 0 && fim > ini, 'script do dicionário encontrado');
  let src = html.slice(html.indexOf('>', ini) + 1, fim);
  src = src.replace(/\}\)\(\);\s*$/,
    'window.__d={findVoicings,svg,Q,set(r,q,m,b){root=r;quality=q;mode=m;bassRoot=b;},getMode:()=>mode};\n})();');
  const els = {};
  const el = (id) => els[id] || (els[id] = {
    id, innerHTML: '', textContent: '', hidden: true,
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, f) { if (f) this._s.add(c); else this._s.delete(c); },
      contains(c) { return this._s.has(c); },
    },
    setAttribute() {}, addEventListener() {},
  });
  const ctx = {
    console,
    document: { getElementById: el, addEventListener() {} },
    _lockScroll() {}, _unlockScroll() {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { ctx, d: ctx.__d, el };
}

function conferirDigitacao(v, rotulo) {
  const notes = v.notes.filter((n) => n.fret > 0);
  const dedos = new Set(notes.map((n) => n.finger));
  assert.ok(dedos.size <= 4, `${rotulo}: ${dedos.size} dedos`);
  for (const n of notes) {
    assert.ok(n.finger >= 1 && n.finger <= 4, `${rotulo}: dedo ${n.finger} na casa ${n.fret}`);
    for (const m of notes) {
      if (n.finger === m.finger) {
        assert.equal(n.fret, m.fret, `${rotulo}: mesmo dedo em casas diferentes`);
      }
      if (n.fret < m.fret) {
        assert.ok(n.finger <= m.finger, `${rotulo}: dedo fora da ordem das casas`);
      }
    }
  }
  const grupos = {};
  notes.forEach((n) => { (grupos[n.finger] = grupos[n.finger] || []).push(n); });
  for (const membros of Object.values(grupos)) {
    if (membros.length < 2) continue;
    const min = Math.min(...membros.map((n) => n.string));
    const max = Math.max(...membros.map((n) => n.string));
    for (let corda = min + 1; corda < max; corda++) {
      const meio = v.notes.find((n) => n.string === corda);
      assert.ok(meio, `${rotulo}: pestana cruza corda muda`);
      assert.ok(meio.fret >= membros[0].fret,
        `${rotulo}: pestana abafaria corda do meio`);
      if (meio.fret === membros[0].fret) {
        assert.equal(meio.finger, membros[0].finger,
          `${rotulo}: mesma casa com outro dedo dentro da pestana`);
      }
    }
  }
}

test('varredura completa: nenhuma posição com mais de 4 dedos', () => {
  const { d } = carregar();
  let combinacoes = 0;
  let posicoes = 0;
  for (const mode of ['acordes', 'triades', 'power', 'tetrades', 'suspensos', 'extensoes']) {
    for (const q of Object.keys(d.Q)) {
      const naCategoria = mode === 'triades'
        ? ['major', 'minor', 'diminished', 'augmented'].includes(q)
        : d.Q[q].m === mode;
      if (!naCategoria) continue;
      for (let r = 0; r < 12; r++) {
        const baixos = [null, ...d.Q[q].v.map((x) => (r + x) % 12)];
        for (const b of baixos) {
          combinacoes++;
          d.set(r, q, mode, b);
          const galeria = d.findVoicings();
          if (b === null) {
            assert.ok(galeria.length > 0, `sem posição: raiz ${r} ${q} ${mode}`);
          }
          for (const v of galeria) {
            posicoes++;
            conferirDigitacao(v, `raiz ${r} ${q} ${mode} baixo ${b}`);
            const pcs = new Set(v.notes.map((n) => n.pc));
            for (const x of d.Q[q].v) {
              // extensões opcionais podem ser omitidas em voicing simplificado
              if (x === 7) continue; // quinta omitida é voicing padrão (ex.: C7 aberto)
              if ([14, 17].includes(x) && d.Q[q].v.length > 6) continue;
              assert.ok(pcs.has((r + x) % 12), `nota da formação ausente: ${r} ${q}`);
            }
          }
        }
      }
    }
  }
  assert.ok(combinacoes > 2900, `combinações varridas: ${combinacoes}`);
  assert.ok(posicoes > 30000, `posições conferidas: ${posicoes}`);
});

test('dicionário abre em ACORDES e não lembra tríades entre aberturas', () => {
  const { ctx, d, el } = carregar();
  assert.equal(d.getMode(), 'acordes', 'estado inicial');
  assert.ok(html.includes('class="chdict-pill active" id="chdict-mode-chords"'),
    'botão ACORDES ativo no HTML');
  ctx.mapSetChordMode('triades');
  assert.equal(d.getMode(), 'triades');
  ctx.abrirDicionarioAcordes();
  assert.equal(d.getMode(), 'acordes', 'reabrir volta para acordes');
  assert.ok(el('chdict-mode-chords').classList.contains('active'));
  assert.ok(!el('chdict-mode-triads').classList.contains('active'));
  ctx.mapSetChordMode('triades');
  ctx.mapClearChordExtensions();
  assert.equal(d.getMode(), 'acordes', 'limpar volta para acordes');
  // menor puro é acorde, não só tríade
  ctx.mapChordSearch('Am');
  assert.equal(d.getMode(), 'acordes');
});

test('formas conhecidas primeiro, com digitação de mão de verdade', () => {
  const { d } = carregar();
  d.set(0, 'major', 'acordes', null);
  const c = d.findVoicings()[0];
  assert.ok(c.curated, 'Dó aberto curado primeiro');
  assert.deepEqual([...c.notes.map((n) => n.fret)], [3, 2, 0, 1, 0]);
  d.set(5, 'major', 'acordes', null);
  const f = d.findVoicings()[0];
  assert.deepEqual([...f.notes.map((n) => n.finger)], [1, 3, 4, 2, 1, 1], 'Fá com pestana: 4 dedos');
  d.set(9, 'minor', 'acordes', null);
  const am = d.findVoicings()[0];
  assert.ok(am.curated, 'Lá menor aberto curado primeiro');
  // tríade menor transposta não tem dedo 0 nem dedo repetido em casa diferente
  d.set(0, 'minor', 'triades', null);
  for (const v of d.findVoicings()) conferirDigitacao(v, 'tríade de Dó menor');
});

test('pestana desenhada também em posição calculada', () => {
  const { d } = carregar();
  d.set(0, 'major', 'acordes', null);
  const calculada = d.findVoicings().find((v) => !v.curated &&
    new Set(v.notes.filter((n) => n.finger).map((n) => n.finger)).size <
    v.notes.filter((n) => n.finger).length);
  assert.ok(calculada, 'existe calculada com dedo repetido (pestana)');
  assert.ok(d.svg(calculada).includes('class="chdict-pestana"'),
    'barra verde da pestana no SVG da calculada');
});

test('apresentação não parece 5 dedos: um selo por dedo, pestana é barra única', () => {
  const { d } = carregar();
  // Exemplo que parecia 5 dedos: Dó forma tipo A, 5 cordas pressionadas, 2 dedos
  d.set(0, 'major', 'acordes', null);
  const galeria = d.findVoicings();
  const tipoA = galeria.find((v) => v.notes.filter((n) => n.fret > 0).length === 5 &&
    new Set(v.notes.filter((n) => n.fret > 0).map((n) => n.finger)).size === 2);
  assert.ok(tipoA, 'posição de 5 cordas e 2 dedos existe');
  const desenho = d.svg(tipoA);
  assert.equal((desenho.match(/class="chdict-dedo"/g) || []).length, 2,
    'só 2 selos de dedo desenhados');
  assert.equal((desenho.match(/class="chdict-nota"/g) || []).length, 0,
    'nenhum círculo por corda na pestana');
  assert.equal((desenho.match(/class="chdict-pestana"/g) || []).length, 2,
    'duas barras de pestana');
  // Fá: 6 cordas, 4 dedos, 4 selos
  d.set(5, 'major', 'acordes', null);
  const fa = d.findVoicings()[0];
  assert.equal((d.svg(fa).match(/class="chdict-dedo"/g) || []).length, 4);
  // Varredura visual amostrada: selos == dedos distintos, sempre <= 4
  for (const mode of ['acordes', 'triades', 'power', 'tetrades', 'suspensos', 'extensoes']) {
    for (const q of Object.keys(d.Q)) {
      const naCategoria = mode === 'triades'
        ? ['major', 'minor', 'diminished', 'augmented'].includes(q)
        : d.Q[q].m === mode;
      if (!naCategoria) continue;
      for (let r = 0; r < 12; r++) {
        d.set(r, q, mode, null);
        for (const v of d.findVoicings()) {
          const dedos = new Set(v.notes.filter((n) => n.fret > 0).map((n) => n.finger));
          const selos = (d.svg(v).match(/class="chdict-dedo"/g) || []).length;
          assert.equal(selos, dedos.size, `selos ${selos} != dedos ${dedos.size}: ${r} ${q} ${mode}`);
          assert.ok(selos <= 4, `mais de 4 selos: ${r} ${q} ${mode}`);
          if (['acordes', 'tetrades', 'suspensos', 'extensoes'].includes(mode)) {
            assert.ok(v.notes.length >= 4, `${mode} com ${v.notes.length} cordas parece tríade: ${r} ${q}`);
          }
          if (mode === 'triades') assert.equal(v.notes.length, 3, `tríade com ${v.notes.length} cordas: ${r} ${q}`);
          if (mode === 'power') {
            assert.ok(v.notes.length >= 2 && v.notes.length <= 4, `power com ${v.notes.length} cordas: ${r} ${q}`);
            assert.ok([...new Set(v.notes.map((n) => n.pc))].every((pc) => pc === r || pc === (r + 7) % 12),
              `power fora de tônica/quinta: ${r} ${q}`);
          }
        }
      }
    }
  }
});

test('categorias concretas na abazinha e no dicionário, sem “3 notas”', () => {
  const { ctx, d, el } = carregar();
  assert.ok(!html.includes('3 NOTAS'), 'rótulo sem “3 notas”');
  for (const id of ['mapa-modo-acorde', 'mapa-modo-triade', 'mapa-modo-power',
    'mapa-modo-tetrade', 'mapa-modo-suspenso', 'mapa-modo-extensao',
    'chdict-mode-chords', 'chdict-mode-triads', 'chdict-mode-power',
    'chdict-mode-tetrads', 'chdict-mode-suspended', 'chdict-mode-extensions']) {
    assert.ok(html.includes(`id="${id}"`), `botão ${id} existe`);
  }
  // Am7 é tétrade: abre em TÉTRADE, deriva as outras categorias da mesma raiz
  ctx.abrirMapaNota('Am7');
  assert.equal(d.getMode(), 'tetrades');
  assert.ok(el('mapa-nota-result').innerHTML.includes('TÉTRADE'));
  assert.ok(el('mapa-modo-tetrade').classList.contains('active'));
  ctx.mapaNotaModo('triades');
  assert.equal(d.getMode(), 'triades');
  assert.ok(el('mapa-nota-result').innerHTML.includes('TRÍADE'));
  assert.equal(el('mapa-nota-nome').textContent, 'Am');
  ctx.mapaNotaModo('power');
  assert.equal(d.getMode(), 'power');
  assert.equal(el('mapa-nota-nome').textContent, 'A5');
  assert.ok(el('mapa-nota-result').innerHTML.includes('POWER CHORD'));
  ctx.mapaNotaModo('suspensos');
  assert.equal(el('mapa-nota-nome').textContent, 'Asus4');
  ctx.mapaNotaModo('extensoes');
  assert.equal(el('mapa-nota-nome').textContent, 'Am9');
  ctx.mapaNotaModo('acordes');
  assert.equal(el('mapa-nota-nome').textContent, 'Am');
  ctx.mapaNotaModo('tetrades');
  assert.equal(el('mapa-nota-nome').textContent, 'Am7', 'volta ao original');
  ctx.fecharMapaNota();
  assert.equal(d.getMode(), 'tetrades');
  // Dó maior deriva C5, Cmaj7, Csus4 e Cadd9
  ctx.abrirMapaNota('C');
  assert.equal(d.getMode(), 'acordes');
  ctx.mapaNotaModo('power');
  assert.equal(el('mapa-nota-nome').textContent, 'C5');
  ctx.mapaNotaModo('tetrades');
  assert.equal(el('mapa-nota-nome').textContent, 'Cmaj7');
  ctx.mapaNotaModo('suspensos');
  assert.equal(el('mapa-nota-nome').textContent, 'Csus4');
  ctx.mapaNotaModo('extensoes');
  assert.equal(el('mapa-nota-nome').textContent, 'Cadd9');
  ctx.fecharMapaNota();
  // Diminuta é tríade: ACORDE e EXTENSÃO desabilitados, TÉTRADE vira dim7
  ctx.abrirMapaNota('Bdim');
  assert.equal(d.getMode(), 'triades');
  assert.equal(el('mapa-modo-acorde').disabled, true);
  assert.equal(el('mapa-modo-extensao').disabled, true);
  assert.ok(el('mapa-nota-result').innerHTML.includes('TRÍADE'));
  ctx.mapaNotaModo('tetrades');
  assert.equal(el('mapa-nota-nome').textContent, 'Bdim7');
  ctx.fecharMapaNota();
  // Dicionário: mesmas categorias, busca cai na categoria certa
  ctx.abrirDicionarioAcordes();
  assert.equal(d.getMode(), 'acordes', 'dicionário abre em acordes');
  ctx.mapChordSearch('C5');
  assert.equal(d.getMode(), 'power');
  ctx.mapChordSearch('Csus4');
  assert.equal(d.getMode(), 'suspensos');
  ctx.mapChordSearch('Cmaj7');
  assert.equal(d.getMode(), 'tetrades');
  ctx.mapChordSearch('Cadd9');
  assert.equal(d.getMode(), 'extensoes');
  ctx.mapSetChordMode('power');
  assert.equal(d.getMode(), 'power');
  assert.ok(el('chdict-mode-power').classList.contains('active'));
});
