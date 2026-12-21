// 2026-12-21: cabeçalhos de todos os menus no padrão do
// Dicionário de Acordes (logo oficial M, título 15/900, kicker verde,
// fechar × vermelho em quadradinho vidrado visual 35px, toque invisível 44px, fundo/borda/sombra iguais, claro/escuro).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('mm-cabecalhos-padrao-style'),
  html.indexOf('</script>', html.indexOf('mm-cabecalhos-padrao-script')));

test('referência do dicionário intacta e padrão espelha suas medidas', () => {
  assert.match(html, /\.chdict-header\{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:calc\(16px \+ env\(safe-area-inset-top,0px\)\) 20px 14px;background:rgba\(8,13,26,\.96\);border-bottom:1px solid rgba\(10,158,110,\.2\)/);
  assert.match(bloco, /\.mm-std-header\{[^}]*gap:10px!important;min-height:68px;[^}]*padding:calc\(16px \+ env\(safe-area-inset-top,0px\)\) 20px 14px!important;background:rgba\(8,13,26,\.96\)!important;border-bottom:1px solid rgba\(10,158,110,\.2\)!important;box-shadow:/);
  assert.match(bloco, /\.mm-std-mark,\.chdict-mark\{width:38px;height:38px;[^}]*border-radius:12px;overflow:hidden;background:#06060c;border:1px solid rgba\(46,230,168,\.32\)/);
  assert.match(bloco, /\.mm-std-mark img,\.chdict-mark img\{width:100%;height:100%;display:block;object-fit:cover/);
  assert.match(bloco, /\.mm-std-title\{font-size:15px!important;font-weight:900!important;letter-spacing:\.25px!important/);
  assert.match(bloco, /\.mm-std-kicker\{font-size:8px;font-weight:800;letter-spacing:1\.8px;color:#0a9e6e/);
  assert.match(bloco, /\.mm-std-close\{width:44px!important;height:44px!important;min-height:44px!important;min-width:44px!important;[^}]*border:none!important;background:transparent!important;color:#ff5b6a!important/);
  assert.match(bloco, /\.mm-std-close svg\{width:13px;height:13px;padding:10px;[^}]*border:1px solid rgba\(255,255,255,\.14\);background:linear-gradient\(145deg,rgba\(255,255,255,\.09\),rgba\(255,255,255,\.03\)\);border-radius:10px/);
});

test('todos os menus/painéis/modais estão na lista do padrão', () => {
  const esperados = [
    '.chdict-header', '.biblioteca-header', '.evento-detalhe-header',
    '.bt-head', '#tuner-panel .tuner-head', '.chat-global-header',
    '.amigos-header', '#sala-painel > div:first-child',
    '#modal-sala .modal-box > div:first-child > div:first-child',
    '.rede-scan-topo', '.mm-picker-head', '.pads-header',
    '.metro-panel-head', '.cc-title-row', '.tp-title-row',
    '.rep-title-row', '.mapa-nota-head', '.hp-header',
    '.notif-panel-header', '#cal-overlay > div:first-child',
    '#admin-painel > .adm-header',
    '#modal-historico-shows > div > div:first-child',
    '#modal-stats > div > div:first-child', '.modal-addmusica-header',
    '#modal-setlist-publico .modal-box > div:first-child > div:first-child',
    '#modal-bpm-mic > div > div:first-child',
    '.modal-editar-title', '.modal-evento-title',
    '#modal-alterar-senha h3', '#modal-esqueci-senha h3',
  ];
  for (const sel of esperados)
    assert.ok(bloco.includes("'" + sel + "'"), 'fora do padrão: ' + sel);
  // cada seletor existe de fato no HTML (stats é criado via DOM)
  for (const classe of ['biblioteca-header','evento-detalhe-header','bt-head',
      'tuner-head','chat-global-header','amigos-header','rede-scan-topo',
      'mm-picker-head','pads-header','metro-panel-head','cc-title-row',
      'tp-title-row','rep-title-row','mapa-nota-head','hp-header',
      'notif-panel-header','modal-addmusica-header','modal-editar-title',
      'modal-evento-title'])
    assert.ok(html.includes('class="' + classe) || html.includes(' ' + classe),
      'classe sumiu do HTML: ' + classe);
  for (const id of ['sala-painel','modal-sala','cal-overlay','admin-painel',
      'modal-historico-shows','modal-setlist-publico','modal-bpm-mic',
      'modal-alterar-senha','modal-esqueci-senha'])
    assert.ok(html.includes('id="' + id + '"'), 'id sumiu do HTML: ' + id);
});

test('decorador não duplica marca, preserva ações e cobre dinâmicos', () => {
  assert.match(bloco, /dataset\.mmStdHeader/);
  assert.match(bloco, /querySelector\('\.mm-std-mark,\.chdict-mark'\)/);
  assert.match(bloco, /MutationObserver/);
  assert.match(bloco, /mm-std-action/);
  // nenhum onclick foi reescrito pelo bloco novo
  assert.ok(!/onclick\s*=/.test(bloco), 'bloco não pode trocar ações');
});

test('tema claro e celular/tablet/PC', () => {
  assert.match(bloco, /body\.theme-light \.mm-std-header\{background:rgba\(250,250,248,\.97\)!important/);
  assert.match(bloco, /body\.theme-light \.mm-std-title\{color:#1a1a1e!important\}/);
  assert.match(bloco, /body\.theme-light \.mm-std-close\{/);
  assert.match(bloco, /@media\(max-width:560px\)\{[\s\S]*?\.mm-std-header\{padding-left:14px!important;padding-right:14px!important/);
  assert.match(bloco, /@media\(min-width:561px\) and \(max-width:900px\)/);
  // evento com muitas ações: marca some no celular, título quebra sem sobrepor
  assert.match(bloco, /\.evento-detalhe-header \.mm-std-mark\{display:none\}/);
  assert.match(bloco, /\.mm-std-title\{[^}]*white-space:normal;overflow:visible/);
});
