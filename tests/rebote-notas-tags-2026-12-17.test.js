// Rebote da seção, notas próximas e tags — 2026-12-17.
// Autorização do Neto: só estes três itens.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function extrair(inicio, fim, ctx) {
  const i = html.indexOf(inicio);
  assert.ok(i >= 0, inicio);
  vm.runInContext(html.slice(i, html.indexOf(fim, i)), ctx);
}

test('swipe: acompanha o dedo 1:1, sem salto antes de Editar/Duplicar', () => {
  const ctx = { console, _partSwipeExcluirLimite: () => 260 };
  vm.createContext(ctx);
  extrair('function _partSwipeTx(g, dx)', 'function _partSwipeAplicar', ctx);
  const tx = (g, dx) => vm.runInContext(
    `_partSwipeTx(${JSON.stringify(g)}, ${dx})`, ctx);
  // 1:1 com o dedo desde o primeiro movimento, sem ficar atrás.
  assert.equal(tx({}, 8), 8);
  assert.equal(tx({}, 56), 56, 'curto revela Editar/Duplicar');
  assert.equal(tx({}, 168), 168, 'aberta por inteiro');
  assert.equal(tx({}, -8), -8, 'esquerda: acompanha o dedo sem salto');
  assert.equal(tx({}, -56), -56, 'esquerda curto revela Limpar/Excluir');
  assert.equal(tx({}, -168), -168, 'esquerda aberta por inteiro');
  assert.equal(tx({ abertaEsquerda: true }, -56), 112, 'fechar a partir de aberta');
  assert.equal(tx({ base: 40 }, 10), 50, 'pegar no meio do encaixe não salta');
  // Aplica já no evento que ativa o swipe (sem esperar o próximo move).
  assert.match(html, /g\.modo = 'swipe';[\s\S]*?g\.part\.classList\.add\('gesto-ativo'\);[\s\S]*?_partSwipeAplicar\(g, dx\);/);
  // Posição final usa o mesmo deslocamento compensado.
  assert.match(html, /var posicaoFinal = _partSwipeTx\(g, dx\);/);
  // Puxar forte continua editando na hora; curto revela as opções.
  assert.match(html, /_puxouForteEditar[\s\S]*?_partEntrarEdicao\(g\.part\)/);
  assert.match(html, /else if \(posicaoFinal >= 56\) \{\s*\n\s*_partDefinirAcoesEsquerda\(g\.part, true\);/);
});

test('notas bem mais próximas do ponto, cursor alinhado', () => {
  assert.match(html, /\.chord-area \{[^}]*letter-spacing: normal; word-spacing: -0\.42em/s);
  assert.match(html, /\.cifra-espelho \{[^}]*letter-spacing: normal; word-spacing: -0\.42em/s);
  // Ponto continua cinza transparente e texto salvo intacto.
  assert.match(html, /\.cifra-ponto \{[^}]*color: rgba\(138,143,152,\.42\)/s);
  assert.match(html, /acorde \+ ' · ' : trecho/);
});

test('tags: só Adoração, Celebração, Hino, Oração + personalizada', () => {
  assert.match(html, /var _TAG_SUGERIDAS = \['Adoração','Celebração','Hino','Oração'\];/);
  assert.doesNotMatch(html, /_TAG_SUGERIDAS = \[[^\]]*'(lenta|animada|louvor|abertura|encerramento|gospel|pop|rock|instrumental)'/);

  const ctx = { console };
  vm.createContext(ctx);
  extrair('var _TAG_SUGERIDAS', '// ── Filtro da biblioteca', ctx);
  const run = code => vm.runInContext(code, ctx);
  assert.equal(run(`_tagExibir('adoração')`), 'Adoração');
  assert.equal(run(`_tagExibir('minha-tag')`), 'Minha tag');
  // Antiga salva em minúscula conta como selecionada, sem duplicar.
  run(`_tagsSelecionadas = ['adoração','lenta'];`);
  assert.equal(run(`_tagSelecionada('Adoração')`), true);
  run(`_tagAlternar('Adoração');`);
  assert.deepEqual([...run(`_tagsSelecionadas`)], ['lenta'],
    'alternar remove a variante antiga e mantém as demais salvas');
  run(`_tagAlternar('Hino');`);
  assert.deepEqual([...run(`_tagsSelecionadas`)], ['lenta', 'Hino']);
  // Personalizada entra com inicial maiúscula e sem duplicar caixa.
  const input = { value: 'vigília', focus() {} };
  ctx._input = input;
  assert.equal(run(`_tagPersonalizadaAdicionar(_input)`), true);
  assert.ok(run(`_tagsSelecionadas`).includes('Vigília'));
  input.value = 'VIGÍLIA';
  run(`_tagPersonalizadaAdicionar(_input);`);
  assert.equal(run(`_tagsSelecionadas.filter(t => _tagChave(t) === 'vigília').length`), 1);
  // Filtro da biblioteca casa caixa diferente (antiga x nova).
  assert.match(html, /s\.tags\.some\(function\(t\) \{ return _tagChave\(t\) === _tagChave\(_tagAtiva\); \}\)/);
  assert.match(html, /_e\(_tagExibir\(t\)\)/);
});
