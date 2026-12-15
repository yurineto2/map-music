// Regressão 2026-12-15: BPM salvo ao lado do cantor no título da aba
// principal (e no show/visitante). Causa: o cabeçalho só recebia nome e
// artista; o BPM já existia na música, mas nunca era exibido ali.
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

function montarCabecalho() {
  const elementos = {};
  function el(id) {
    if (!elementos[id]) {
      const classes = new Set();
      elementos[id] = {
        id, textContent: '', style: {},
        classList: {
          toggle: (c, f) => { if (f) classes.add(c); else classes.delete(c); },
          contains: (c) => classes.has(c)
        }
      };
    }
    return elementos[id];
  }
  const fn = new Function('document',
    extrairFuncao('_atualizarCabecalhoCifra') + '; return _atualizarCabecalhoCifra;');
  return { el, atualizar: fn({ getElementById: el }) };
}

test('BPM salvo aparece ao lado do cantor', () => {
  const c = montarCabecalho();
  c.atualizar('Tempo Perdido', 'Legião Urbana', 93);
  assert.strictEqual(c.el('cifra-titulo').textContent, 'Tempo Perdido');
  assert.strictEqual(c.el('cifra-artista').textContent, 'Legião Urbana');
  assert.strictEqual(c.el('cifra-bpm').textContent, '· 93 BPM');
  assert.strictEqual(c.el('cifra-bpm').style.display, '');
  assert.strictEqual(c.el('cifra-subtitulo').style.display, 'flex');
  assert.ok(c.el('cifra-cabecalho').classList.contains('visivel'));
});

test('sem BPM salvo nada é inventado ao lado do cantor', () => {
  const c = montarCabecalho();
  for (const semBpm of [null, undefined, 0, '', 'abc', -5, 9999]) {
    c.atualizar('Música', 'Cantor', semBpm);
    assert.strictEqual(c.el('cifra-bpm').textContent, '', 'bpm=' + semBpm);
    assert.strictEqual(c.el('cifra-bpm').style.display, 'none');
    assert.strictEqual(c.el('cifra-artista').textContent, 'Cantor');
  }
});

test('sem cantor o BPM aparece sozinho, sem separador sobrando', () => {
  const c = montarCabecalho();
  c.atualizar('Música', '', 120);
  assert.strictEqual(c.el('cifra-artista').style.display, 'none');
  assert.strictEqual(c.el('cifra-bpm').textContent, '120 BPM');
  assert.strictEqual(c.el('cifra-subtitulo').style.display, 'flex');
});

test('sem música o cabeçalho some e limpa o BPM anterior', () => {
  const c = montarCabecalho();
  c.atualizar('Música', 'Cantor', 93);
  c.atualizar('', '');
  assert.ok(!c.el('cifra-cabecalho').classList.contains('visivel'));
  assert.strictEqual(c.el('cifra-bpm').textContent, '');
  assert.strictEqual(c.el('cifra-subtitulo').style.display, 'none');
});

test('estrutura e caminhos que alimentam o BPM do título', () => {
  assert.match(html, /id="cifra-cabecalho"[\s\S]*?id="cifra-titulo"[\s\S]*?id="cifra-artista"[\s\S]*?id="cifra-bpm"/);
  // Biblioteca/evento/show do anfitrião: BPM salvo, ou rascunho ainda não salvo
  assert.match(html, /_atualizarCabecalhoCifra\(currentSong \? currentSong\.name : \(_impMeta \? _impMeta\.titulo : ''\), currentSong \? currentSong\.artista : \(_impMeta \? _impMeta\.artista : ''\), _bpmRascunho != null \? _bpmRascunho : \(currentSong \? currentSong\.bpm : \(_impMeta \? _impMeta\.bpm : null\)\), currentSong \? currentSong\.capo : \(_impMeta \? _impMeta\.capotraste : 0\), currentSong \? \(currentSong\.tom \|\| currentSong\.tonalidade\) : \(_impMeta \? _impMeta\.tom : ''\)\)/);
  // Importação: BPM detectado na cifra
  assert.match(html, /_atualizarCabecalhoCifra\(cifraMetadados\.titulo \|\| '', cifraMetadados\.artista \|\| '', cifraMetadados\.bpm \|\| null, cifraMetadados\.capotraste \|\| 0, cifraMetadados\.tom \|\| ''\)/);
  // Sala: anfitrião envia o BPM salvo (nunca o padrão 120 do metrônomo)
  assert.match(html, /currentSongBpm: \(function\(\) \{/);
  assert.match(html, /if \(_cur\) return _cur\.bpm \|\| null;/);
  // Visitante exibe o que veio no estado
  assert.match(html, /_atualizarCabecalhoCifra\(estado\.currentSongName, estado\.currentSongArtista \|\| '', estado\.currentSongBpm \|\| null, estado\.currentSongCapo \|\| 0\)/);
});
