// 2026-12-20: tom sempre na nomenclatura (Tom: D), nunca por extenso.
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

test('nomenclatura: D, C#, Eb, Dm; extenso antigo normaliza', () => {
  const ctx = { console, Math, Number, String, Array, Object };
  vm.createContext(ctx);
  vm.runInContext(
    "var _TOM_NOTAS = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];\n" +
    ['_transposicaoValida', '_transposicaoSalva', '_tomOriginalValido',
     '_tomOriginalSalvo', '_tomDeslocar', '_tomNomenclatura',
     '_tomAtualDeConfig', '_tomDetectadoRotulo'].map(fn).join('\n'), ctx);
  for (const t of ['C', 'C#', 'D', 'Eb', 'F', 'G', 'A', 'B', 'Cm', 'Dm', 'Ebm'])
    assert.strictEqual(ctx._tomNomenclatura(t), t);
  assert.strictEqual(ctx._tomNomenclatura('Ré'), 'D');
  assert.strictEqual(ctx._tomNomenclatura('Fá'), 'F');
  assert.strictEqual(ctx._tomNomenclatura('Ré menor'), 'Dm');
  assert.strictEqual(ctx._tomNomenclatura('Mi♭'), 'Eb');
  assert.strictEqual(ctx._tomNomenclatura(''), '');
  // Biblioteca D, evento +2 = E, sem nome extenso em nenhum caminho.
  assert.strictEqual(ctx._tomNomenclatura(ctx._tomAtualDeConfig(
    { tomOriginal: 'D', transposicao: 0, parts: [] })), 'D');
  assert.strictEqual(ctx._tomNomenclatura(ctx._tomAtualDeConfig(
    { tomOriginal: 'D', transposicao: 2, parts: [] })), 'E');
});

test('sem mapa extenso; cantinho e seletor usam nomenclatura', () => {
  assert.ok(!html.includes('_TOM_NOMES_PT'));
  assert.ok(!html.includes('_tomNomePt'));
  assert.ok(html.includes("'Tom: ' + _tomRot"));
  assert.ok(html.includes("(nota ? _tomNomenclatura(nota) : 'Sem tom')"));
  // Repertório/Show e campo harmônico já exibiam nomenclatura.
  assert.ok(html.includes("meta.push('Tom: ' + _ve(it.tom))"));
  assert.ok(html.includes("label.innerText = 'Tom: ' + tonalidade.rotulo"));
});
