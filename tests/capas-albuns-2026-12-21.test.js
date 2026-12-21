// 2026-12-21: capas geradas elegantes dos álbuns — gradiente profundo,
// malha de luz, anéis/onda desenhados e monograma, com paleta
// harmoniosa determinística por música. Nome/autor intactos, sem
// emoji nem foto externa; Biblioteca, evento e Show coerentes.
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
  const ctx = { console, Math, String, escapeHtml: s => String(s) };
  vm.createContext(ctx);
  const paletas = html.slice(html.indexOf('const ALBUM_PALETTES'),
    html.indexOf('function _capaHash'));
  return vm.runInContext(paletas + [
    '_capaHash', '_capaDaAssinatura', 'albumColor', '_capaDaMusica',
    '_capaEstilo', '_capaIniciais', '_capaArteHtml', '_capaMetaHtml',
  ].map(fn).join('\n') +
  '\n;({ ALBUM_PALETTES, _capaHash, albumColor, _capaDaMusica,' +
  ' _capaEstilo, _capaIniciais, _capaArteHtml, _capaMetaHtml })', ctx);
}
function luminancia(hex) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
const contrasteBranco = hex => 1.05 / (luminancia(hex) + 0.05);

test('determinística por nome + autor, igual em qualquer aparelho', () => {
  const A = montar();
  const a = A._capaDaMusica({ id: 1, name: 'O Escudo', artista: 'Voz da Verdade' });
  const b = A._capaDaMusica({ id: 999, name: 'o escudo', artista: 'voz da verdade' });
  assert.deepEqual({ ...a }, { ...b });
  const c = A._capaDaMusica({ id: 1, name: 'Outra Música', artista: 'Voz da Verdade' });
  assert.notEqual(A._capaHash('O Escudo · Voz da Verdade'),
    A._capaHash('Outra Música · Voz da Verdade'));
  assert.ok(A.ALBUM_PALETTES.some(p => p[0] === c.ac1));
  assert.match(A._capaEstilo(a),
    /^--ac1:#[0-9a-f]{6};--ac2:#[0-9a-f]{6};--ac3:#[0-9a-f]{6};--ac-angulo:\d+deg;--ac-x:\d+%;--ac-y:\d+%$/);
});

test('paletas profundas harmoniosas com contraste para texto branco', () => {
  const A = montar();
  assert.ok(A.ALBUM_PALETTES.length >= 10);
  for (const [base, meio, luz] of A.ALBUM_PALETTES) {
    assert.ok(contrasteBranco(base) >= 7, base + ' base');
    assert.ok(contrasteBranco(meio) >= 4.5, meio + ' meio');
    assert.ok(luminancia(luz) > luminancia(meio), luz + ' é a luz da família');
  }
  // Nada das cores saturadas antigas que ele não gostou.
  for (const feia of ['#a855f7', '#ef4444', '#ec4899', '#d946ef', '#eab308'])
    assert.ok(!html.includes(feia), feia + ' fora');
});

test('arte desenhada: anéis, onda e malha, sem foto externa nem emoji', () => {
  const A = montar();
  for (let v = 0; v < 3; v++) {
    const cor = { ...A._capaDaMusica({ name: 'Música ' + v, artista: 'Autor' }),
      variante: v };
    const arte = A._capaArteHtml(cor);
    assert.match(arte, /capa-anel/);
    assert.match(arte, /capa-onda/);
    assert.match(arte, /capa-malha/);
    assert.ok(!/<img|https?:|emoji/.test(arte));
  }
  assert.deepEqual({ ...A._capaIniciais('O Escudo') }, { ini: 'O', ini2: 'E' });
  assert.deepEqual({ ...A._capaIniciais('') }, { ini: '?', ini2: '' });
  const esc = s => String(s).replace(/</g, '&lt;');
  assert.equal(A._capaMetaHtml('D', 77, esc),
    '<div class="album-cover-bpm">D · 77 <span>BPM</span></div>');
  assert.equal(A._capaMetaHtml('', '—', esc), '');
});

test('Biblioteca, evento e Show usam a mesma capa; dados intactos', () => {
  const usos = html.match(/_capaDaMusica\(/g) || [];
  assert.ok(usos.length >= 4, 'definição + biblioteca + evento + repertório');
  assert.ok((html.match(/_capaArteHtml\(/g) || []).length >= 5);
  assert.ok(html.includes("'<div class=\"album-name\" title=\"' + _e(s.name)"),
    'nome da biblioteca intacto');
  assert.ok(html.includes("_e(s.artista)"), 'autor da biblioteca intacto');
  assert.ok(html.includes('escapeHtml(ev.nome'), 'nome do evento intacto e escapado');
  assert.ok(html.includes('class="rep-capa"'), 'mini capa no repertório do Show');
  assert.ok(html.includes("'<div class=\"rep-pos\">' + (i + 1) + '</div>'"),
    'numeração do Show preservada');
  assert.ok(html.includes('evento-posicao'), 'numeração dentro do evento preservada');
});

test('dimensões e performance: quadrada, miniaturas fixas, sem blur', () => {
  assert.match(html, /\.album-cover \{\s+width: 100%; aspect-ratio: 1;/);
  assert.match(html, /\.evento-cover \{\s+width: 72px; min-width: 72px; height: 72px;/);
  assert.match(html, /\.rep-capa \{[^}]*flex:0 0 46px; width:46px; height:46px;/);
  assert.match(html, /\.album-cover-initials \{[^}]*min-width: 58px; min-height: 58px;/);
  assert.match(html, /\.album-cover-bpm \{[^}]*text-overflow: ellipsis; white-space: nowrap;/);
  const cssCapa = html.slice(html.indexOf('/* Capa gerada:'),
    html.indexOf('/* Brilho diagonal'));
  assert.ok(!/backdrop-filter|animation:/.test(cssCapa),
    'capa estática e leve para grade grande');
});
