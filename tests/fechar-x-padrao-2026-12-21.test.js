// 2026-12-21: fechar padrão = × vermelho desenhado em quadradinho
// vidrado visual 34px, toque invisível 44px, sem texto Fechar no cabeçalho, aria-label Fechar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('mm-cabecalhos-padrao-style'),
  html.indexOf('</script>', html.indexOf('mm-cabecalhos-padrao-script')));

test('só o × vermelho; quadradinho vidro neutro visual 34px nos dois temas', () => {
  assert.match(bloco, /\.mm-std-close\{width:44px!important;height:44px!important;min-height:44px!important;min-width:44px!important;flex:0 0 44px!important;[^}]*border:none!important;background:transparent!important/);
  assert.match(bloco, /\.mm-std-close svg\{[^}]*border:1px solid rgba\(255,255,255,\.14\);background:linear-gradient\(145deg,rgba\(255,255,255,\.09\),rgba\(255,255,255,\.03\)\);border-radius:10px/);
  assert.match(bloco, /backdrop-filter:blur\(10px\) saturate\(1\.35\);-webkit-backdrop-filter:blur\(10px\) saturate\(1\.35\)/);
  assert.match(bloco, /body\.theme-light \.mm-std-close\{color:#d92d3d!important\}body\.theme-light \.mm-std-close svg\{[^}]*border-color:rgba\(24,24,27,\.1\)/);
  // nenhum fundo/borda/sombra vermelha no quadradinho (só o símbolo)
  assert.ok(!/\.mm-std-close[^}]*rgba\(255,(90|60),/.test(bloco));
  assert.ok(!/body\.theme-light \.mm-std-close\{[^}]*rgba\(220,53,69/.test(bloco));
  assert.match(bloco, /\.mm-std-close svg\{width:16px;height:16px;padding:8px;box-sizing:content-box/);
});

test('decorador troca texto/ícone por × desenhado e preserva ação', () => {
  assert.match(bloco, /function padronizarFechar\(b\)/);
  assert.match(bloco, /b\.setAttribute\('aria-label','Fechar'\)/);
  assert.match(bloco, /b\.setAttribute\('title','Fechar'\)/);
  assert.match(bloco, /b\.innerHTML=X_SVG/);
  assert.match(bloco, /stroke-width="2\.7"/);
  assert.ok(!/onclick\s*=/.test(bloco), 'não reescreve onclick existente');
  // dicionário e biblioteca tinham FECHAR/Fechar em texto
  assert.ok(html.includes('class="chdict-close"'));
  assert.ok(html.includes('class="biblioteca-close"'));
});

test('cabeçalhos cobertos; voltar/limpar não viram fechar', () => {
  const conf = (bloco.match(/^\s+\['/gm) || []).length;
  // 29: Notificações saiu do padrão a pedido dele (simples, sem ×).
  assert.ok(conf >= 29, 'CONF+TITULOS=' + conf);
  // fechar identificados também onde antes era null
  for (const sel of ['button[aria-label^="Fechar"]', ':scope > button'])
    assert.ok(bloco.includes(sel), 'seletor fechar ausente: ' + sel);
  // evento: botão é voltar (chevron); notificações simples, sem ×
  assert.match(bloco, /\['\.evento-detalhe-header','\.evento-detalhe-title',null,/);
  assert.match(bloco, /\['#cal-overlay > div:first-child','#cal-title','\.cal-close',null,/);
  assert.ok(!bloco.includes("['.notif-panel-header','h3'"),
    'notificações fora do padrão, sem ×');
  assert.ok(!html.includes('class="notif-close"'));
  assert.ok(html.includes('class="evento-detalhe-back"'));
  assert.ok(html.includes('class="notif-clear-btn"'));
});

test('formulários ganham × no cabeçalho chamando o fechar existente', () => {
  for (const fn of ['fecharEditarMusica','fecharModalEvento',
      'fecharAlterarSenha','fecharEsqueciSenha']) {
    assert.ok(bloco.includes("'" + fn + "'"), fn);
    assert.ok(html.includes('function ' + fn + '('), 'função sumiu: ' + fn);
  }
  assert.match(bloco, /window\[acao\]\(\)/);
});

test('celular/tablet/PC mantêm toque invisível 44px', () => {
  assert.match(bloco, /@media\(max-width:560px\)/);
  assert.match(bloco, /@media\(min-width:561px\) and \(max-width:900px\)/);
  assert.match(bloco, /\.mm-std-close\{[^}]*touch-action:manipulation/);
});

test('Perfil sem × superior esquerdo; outros fechamentos preservados', () => {
  const perfil = html.slice(html.indexOf('<div id="modal-perfil"'),
    html.indexOf('<!-- MODAL HISTÓRICO DE SHOWS -->'));
  assert.ok(!perfil.includes('perfil-hero-close'), 'sem × no banner do Perfil');
  assert.ok(perfil.includes('id="perfil-banner-menu-btn"'), 'menu da capa preservado');
  assert.ok(perfil.includes('id="perfil-btn-cancelar"'), 'Cancelar preservado');
  assert.ok(html.includes("onclick=\"if(event.target===this)fecharModalPerfil()\""),
    'tocar fora fecha');
  assert.ok(html.includes("{ overlayId:'modal-perfil'"), 'puxar para baixo fecha');
  assert.ok(html.includes("['modal-perfil','visivel',_bChamar('fecharModalPerfil')]"),
    'borda esquerda fecha');
  assert.ok(html.includes("abrirModalPerfil:['perfil','modal-perfil','display']"),
    'retorno ao menu preservado');
});

test('Biblioteca tablet: × desenhado, i18n não volta texto Fechar', () => {
  // Causa: mapa i18n punha textContent=Fechar no botão e apagava o SVG.
  assert.ok(!html.includes("'biblioteca-close':'close'"), 'fora do mapa de texto');
  assert.ok(html.includes("['biblioteca-close','close']"), 'só aria/title traduzidos');
  const bib = html.slice(html.indexOf('class="biblioteca-header"'),
    html.indexOf('class="biblioteca-main"'));
  assert.ok(bib.includes('id="biblioteca-close"'), 'botão existe');
  assert.ok(bib.includes('<svg'), '× desenhado na origem');
  assert.ok(!/>Fechar</.test(bib), 'sem texto Fechar no cabeçalho');
  const dic = html.slice(html.indexOf('class="chdict-header"'),
    html.indexOf('class="chdict-content"'));
  assert.ok(!/>FECHAR</.test(dic), 'dicionário sem FECHAR em texto');
  // Varredura residual em qualquer cabeçalho (celular/tablet/PC).
  assert.ok(bloco.includes('Varredura residual'), 'varredura de cabeçalhos');
  assert.ok(bloco.includes('/^(fechar|close|cerrar|×|✕)$/i'));
});
