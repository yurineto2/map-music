const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
function trecho(inicio, fim) {
  const i = html.indexOf(inicio); assert.ok(i >= 0, inicio);
  const j = html.indexOf(fim, i); assert.ok(j > i, fim);
  return html.slice(i, j);
}

test('1: seção nova rola para cima dos botões flutuantes', () => {
  assert.match(html, /_nova\.scrollIntoView\(\{ block: 'end'/);
  assert.match(html, /\.song-part \{ scroll-margin-bottom: calc\(154px/);
  assert.match(html, /\.main-layout \{ padding: 16px 16px calc\(154px/);
});

test('2: capo ao lado do metrônomo, rascunho até Salvar, tom soante preservado', () => {
  const metro = html.indexOf('id="metro-fab-btn"');
  const capo = html.indexOf('id="editor-capo-select-btn"');
  const badge = html.indexOf('id="tom-original-badge"');
  assert.ok(capo > 0 && metro > capo && badge > metro, 'ordem tom, capo, metrônomo em todas as versões');
  assert.match(html, /'editor-capo-select': \{\s+titulo: 'Capotraste', aoMudar: '_capoEditorMudou'/);
  assert.match(html, /var delta = _capoAtual\(\) - novo;/);
  assert.match(html, /if \(_capoRascunho != null\) songs\[currentSongIndex\]\.capo = _capoRascunho;/);
  assert.match(html, /capo: _capoRascunho != null \? _capoRascunho : 0/);
  assert.match(html, /body\.viewer-mode #editor-capo-select-btn/);
  // transposição preserva espaços/linhas e só mexe em acorde
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(trecho('function _capoTransporNota', 'function normStr('), ctx);
  vm.runInContext(trecho('function ehAcorde(tk)', 'function escapeHtml('), ctx);
  const linha = 'C#m7   G/B\npalavra  A';
  const fora = linha.replace(/\S+/g, tk => ctx.ehAcorde(tk) ? ctx._capoTransporAcorde(tk, -2) : tk);
  assert.strictEqual(fora, 'Bm7   F/A\npalavra  G');
});

test('3: Avisos para a sala removido sem lixo; sino/pedido/chat ficam', () => {
  for (const lixo of ['Avisos para a sala', 'sala-chat', 'frases-prontas', 'Frases Prontas',
    '_ultimoAviso', 'enviarAvisoSalaRede', '_redeEnviarAviso', 'map_frases', "tipo: 'aviso'"])
    assert.ok(!html.includes(lixo), lixo);
  assert.ok(html.includes('pedido_sala') && html.includes('id="notif-btn"'));
  assert.ok(html.includes('modal-chat-global'));
});

test('4: Importar Cifra removido sem lixo; capo/BPM salvos ficam', () => {
  for (const lixo of ['modal-cifra', 'menu-import', 'menuImport', 'parsearCifra',
    'abrirModalCifra', '_cifraImportada', 'cifra-textarea', 'pdfjsLib', 'mammoth'])
    assert.ok(!html.includes(lixo), lixo);
  assert.ok(html.includes('currentSongCapo') && html.includes('currentSongBpm'));
  assert.ok(!fs.existsSync(__dirname + '/importar-cifra.test.js'));
});

test('5: limpar seções não ressuscita título/cantor no visitante', () => {
  assert.match(html, /if \(window\._showFonteTelaAtual\) return null;/);
  assert.match(html, /_conteudoNaTela\.some\(function\(c\) \{ return !!c; \}\)/);
  const aplicar = html.slice(html.indexOf('function aplicarEstado(estado)'), html.indexOf('function aplicarEstado(estado)') + 9000);
  assert.match(aplicar, /window\._viewerUltimoNomeMusica = null;\s+currentSongIndex = -1;/);
});

test('6: solicitação acelera com rajada curta e poll imediato ao voltar/abrir', () => {
  assert.match(html, /function _redePollRajada\(segundos\)/);
  assert.match(html, /Date\.now\(\) < _redePollRajadaAte \? 2000/);
  assert.match(html, /_redeAgendarPollGuest\(1000\);/);
  assert.match(html, /_guestRapido \? 2000 : 4000/);
  assert.match(html, /else if \(_redeGuestSinal\) \{ _redeAgendarPollGuest\(0\); \}/);
});

test('7: toque fora de painel pequeno não vaza para o fundo', () => {
  assert.match(html, /function _paineisPequenosAbertos\(\)/);
  assert.match(html, /document\.addEventListener\('pointerdown'[\s\S]{0,900}stopPropagation\(\);\s+\}, true\);/);
  assert.match(html, /_painelCliqueEngolirAte/);
  assert.match(html, /overscroll-behavior:contain/);
  assert.match(html, /id="mapa-nota-popup" role="dialog" aria-modal="true"/);
  assert.match(html, /onpointerdown="_formBackdropInicio\(event,this\)" onclick="if\(_formBackdropDeveFechar\(event,this\)\)mmFecharSeletor\(\)"/);
});

test('8: dicionário — C#m7 tétrade, busca e duplicados corrigidos', () => {
  assert.match(html, /minor7:\{label:'Menor com sétima',suffix:'m7',v:\[0,3,7,10\][^}]*m:'tetrades'\}/);
  assert.match(html, /q:'minor7',kind:'A'/); // forma A gera C#m7 x46454
  assert.ok(!html.includes('majSixNine:{') && !html.includes('maj7add2:{') && !html.includes("aug7:{label"));
  assert.match(html, /minorSixNine:\{label:'Menor com sexta e nona'/);
  assert.match(html, /f:'1 · ♭3 · ♭5 · ♭♭7'/);
  assert.match(html, /'°7':'dim7',add2:'add9','7sus':'sevenSus'/);
  assert.match(html, /for\(var region=0;region<11;region\+\+\)/);
});
