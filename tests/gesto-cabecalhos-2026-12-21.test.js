// 2026-12-21: pressionar o cabeçalho padronizado e puxar pra baixo
// fecha o painel pela ação de fechar existente; soltar antes volta.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('mm-cabecalhos-padrao-style'),
  html.indexOf('</script>', html.indexOf('mm-cabecalhos-padrao-script')));

test('limiar claro: 120px ou puxada rápida a partir de 48px', () => {
  const m = bloco.match(/var GESTO_LIMIAR=(\d+), GESTO_MIN_VELOCIDADE=(\d+), GESTO_VELOCIDADE=([\d.]+);/);
  assert.ok(m, 'constantes do gesto');
  const [limiar, minVel, vel] = [Number(m[1]), Number(m[2]), Number(m[3])];
  assert.strictEqual(limiar, 120);
  assert.strictEqual(minVel, 48);
  const deve = (dy, v) => dy >= limiar || (dy >= minVel && v >= vel);
  assert.strictEqual(deve(119, 0), false, 'antes do limiar volta');
  assert.strictEqual(deve(120, 0), true, 'no limiar fecha');
  assert.strictEqual(deve(60, 0.6), true, 'puxada rápida fecha');
  assert.strictEqual(deve(30, 2), false, 'toque curto não fecha');
  assert.match(bloco, /mm-gesto-pronto/);
});

test('segue o dedo, volta suave, fecha animando e usa o fechar existente', () => {
  assert.match(bloco, /addEventListener\('pointerdown'/);
  assert.match(bloco, /addEventListener\('pointermove'/);
  assert.match(bloco, /addEventListener\('pointerup',terminar\)/);
  assert.match(bloco, /addEventListener\('pointercancel'/);
  assert.match(bloco, /setPointerCapture/);
  assert.match(bloco, /translateY\('\+desloc\+'px\)/);
  assert.match(bloco, /cubic-bezier\(\.34,1\.25,\.64,1\)/, 'volta suave');
  assert.match(bloco, /fechar\.click\(\)/, 'usa a ação de fechar existente');
  // transform prévio (ex.: tuner/mapa centrados) é preservado
  assert.match(bloco, /base:\(cs&&cs\.transform/);
  assert.match(bloco, /estado\.base\+'translateY\(/);
});

test('só cabeçalho: botões, campos e rolagem do conteúdo intactos', () => {
  assert.match(bloco, /\.mm-std-header\{touch-action:none;cursor:grab/);
  assert.match(bloco, /function alvoInterativo/);
  assert.match(bloco, /'button,input,select,textarea,a,label,\[role="button"\]/);
  assert.match(bloco, /if\(alvoInterativo\(e\.target\)\)return;/);
  // eixo horizontal cancela (não rouba gesto lateral)
  assert.match(bloco, /Math\.abs\(dx\)>Math\.abs\(dy\)\+4/);
  // mouse: só botão esquerdo; um ponteiro por vez
  assert.match(bloco, /e\.pointerType==='mouse'&&e\.button!==0/);
  assert.match(bloco, /e\.isPrimary===false/);
});

test('varredura: 30 cabeçalhos com gesto, sem × próprio usa o existente', () => {
  const conf = (bloco.match(/^\s+\['/gm) || []).length;
  assert.ok(conf >= 30, 'CONF+TITULOS=' + conf);
  assert.match(bloco, /instalarGesto\(h,fechar,seletor\)/);
  assert.match(bloco, /instalarGesto\(h,b,null\)/, 'formulários');
  for (const fn of ['fecharNotifPanel', 'fecharCalendario', 'admNavSel'])
    assert.ok(bloco.includes(fn), 'fechar existente: ' + fn);
  assert.ok(bloco.includes("h.querySelector('.evento-detalhe-back')"));
  // gesto antigo de Amigos/Chat saiu (universal assume, sem duplicar)
  assert.ok(!html.includes("overlayId:'modal-amigos'"));
  assert.ok(!html.includes("overlayId:'modal-chat-global'"));
  assert.ok(html.includes("overlayId:'modal-perfil'"), 'perfil mantém o dele');
});

test('entrada e vizinhos: bloco no fim, Escape e × intactos', () => {
  const fim = html.lastIndexOf('mm-cabecalhos-padrao-script');
  // camada do modo claro grafite vive depois do bloco de cabeçalhos
  assert.ok(fim > html.length - 70000, 'bloco continua no fim do documento');
  assert.ok(!/addEventListener\('keydown'/.test(bloco), 'Escape não é tocado');
  assert.match(bloco, /dataset\.mmHeaderGesture/, 'instala uma vez só');
});
