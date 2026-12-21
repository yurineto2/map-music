// Regressão 2026-12-15: edição salvava sozinha (excluir/mover seção,
// swipe no título e BPM aplicado gravavam biblioteca/aparelho/nuvem).
// Regra do Neto: rascunho na tela; só Salvar Alteração/Música persiste.
// Título removido foi o do evento (selo superior); artista fica no topo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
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

test('excluir/desfazer/mover/duplicar seção é rascunho: dirty + sala, sem gravar', () => {
  let dirty = 0, sala = 0;
  const f = new Function('isViewer', '_markDirty', 'broadcastEstado',
    fn('_partesRascunho') + '; return _partesRascunho;')(false, () => dirty++, () => sala++);
  f(); assert.strictEqual(dirty, 1); assert.strictEqual(sala, 1);
  assert.doesNotMatch(fn('_partesRascunho'), /updateStorage|songs\[|_markClean|_fbBackup/);
  assert.strictEqual((html.match(/^\s+_partesRascunho\(\);/gm) || []).length, 6); // + Limpar/Desfazer
  assert.match(html, /btn\.textContent = 'Desfazer'/);
});

test('digitar, título da seção, +PARTE, inserir e transpor marcam dirty sem gravar', () => {
  assert.match(fn('onChordInput'), /if \(!isViewer\) _markDirty\(\)/);
  assert.match(html, /class="part-title-input"[^>]*oninput="_markDirty\(\);broadcastEstado\(\)"/);
  assert.match(html, /id="btn-adicionar-parte" onclick="adicionarParte\(\)" aria-label="Adicionar parte"/);
  assert.match(fn('adicionarParte'), /addPart\(\);\s+_markDirty\(\);\s+broadcastEstado\(\);/);
  assert.match(fn('inserirAcorde'), /_markDirty\(\)/);
  assert.match(fn('transposeAll'), /_markDirty\(\);[^\n]*\n\s+atualizarIndicador\(\);[^\n]*\n\s+broadcastEstado\(\);/);
  for (const n of ['onChordInput', 'adicionarParte', 'transposeAll'])
    assert.doesNotMatch(fn(n), /updateStorage\(\)/);
});

test('swipe/setas no título não grava nem perde rascunho: pede salvar antes', () => {
  const nav = fn('navegarMusicaTitulo');
  assert.doesNotMatch(nav, /updateStorage|songs\[currentSongIndex\]\.(parts|bpm) =/);
  assert.match(nav, /classList\.contains\('dirty'\)[\s\S]*?Salve a alteração antes de trocar de música/);
});

test('BPM aplicado/ajustado é rascunho no cabeçalho e na sala, sem gravar', () => {
  const aplicar = fn('_bpmMicAplicar');
  assert.doesNotMatch(aplicar, /updateStorage|songs\[currentSongIndex\]\.bpm =/);
  assert.match(aplicar, /_metroAplicarBpm\(bpmVal\)/); // clamp+display+rascunho, igual aos +/-
  assert.match(fn('adj'), /_metroAplicarBpm\(_metroBpmSeguro\(bpm\) \+ v\)/);
  assert.match(fn('_metroAplicarBpm'), /_bpmRascunho = bpm;[\s\S]*?_markDirty\(\)/);
  assert.match(html, /_bpmRascunho != null \? _bpmRascunho : \(_curCfgInd \? _curCfgInd\.bpm/);
  assert.match(html, /if \(_bpmRascunho != null\) return _bpmRascunho;/);
});

test('só Salvar persiste; reabrir volta ao salvo e limpa o rascunho', () => {
  assert.match(fn('saveSong'), /_alvoSalvar\.bpm = _metroBpmSeguro[\s\S]*?_alvoSalvar\.parts = parts;[\s\S]*?salvarEventos\(\); else updateStorage\(\);[\s\S]*?_limparRascunhosMusica\(\);[\s\S]*?_markClean\(\)/);
  assert.match(fn('loadSong'), /_aplicarConfigMusicaSalva\(s\)/);
  assert.match(fn('loadSong'), /\(s\.parts \|\| \[\]\)\.forEach/);
});

test('artista salvo continua no topo ao lado do BPM; título do evento fora', () => {
  assert.match(html, /id="cifra-cabecalho"[\s\S]*?id="cifra-titulo"[\s\S]*?id="cifra-artista"[\s\S]*?id="cifra-bpm"/);
  assert.match(html, /currentSong \? currentSong\.artista/);
  assert.doesNotMatch(html, /perf-evento-badge|_atualizarBadgeEvento/);
});
