'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const { SPLASH_SIZES } = require('../scripts/generate-icons.js');

function pngSize(file) {
  const buffer = fs.readFileSync(path.join(root, file));
  assert.equal(buffer.toString('ascii', 1, 4), 'PNG', file + ' não é PNG');
  return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
}

test('iOS tem tela de abertura escura para cada aparelho, sem tela branca do sistema', () => {
  // Mesmo passo do predeploy do hosting: gera ícones e telas de abertura.
  execFileSync(process.execPath, [path.join(root, 'scripts', 'generate-icons.js')]);
  const html = read('index.html');
  assert.ok(SPLASH_SIZES.length >= 15, 'cobertura de aparelhos iOS');
  for (const [w, h, cssW, cssH, dpr, orientacao] of SPLASH_SIZES) {
    const arquivo = 'icons/splash-' + w + 'x' + h + '.png';
    assert.deepEqual(pngSize(arquivo), [w, h], arquivo + ' tamanho errado');
    const media = '(device-width: ' + cssW + 'px) and (device-height: ' + cssH
      + 'px) and (-webkit-device-pixel-ratio: ' + dpr + ') and (orientation: '
      + orientacao + ')';
    assert.ok(
      html.includes('<link rel="apple-touch-startup-image" media="' + media
        + '" href="/' + arquivo + '">'),
      'falta link de abertura ' + arquivo
    );
  }
  // iPhone 12 do Neto e tablet em retrato/paisagem cobertos.
  assert.ok(html.includes('splash-1170x2532.png'));
  assert.ok(html.includes('splash-1668x2388.png'));
  assert.ok(html.includes('splash-2388x1668.png'));
});

test('primeira pintura já nasce escura: fundo, splash, manifest e metas', () => {
  const html = read('index.html');
  assert.match(html, /<html lang="pt-BR" style="background:#06060c/);
  assert.match(html, /html,body\{background:#06060c!important/);
  assert.match(html, /#ob-splash\{[^}]*background:#06060c/);
  assert.match(html, /<meta name="theme-color" content="#06060c">/);
  assert.match(html, /<meta name="color-scheme" content="dark">/);
  assert.match(html, /apple-mobile-web-app-status-bar-style" content="black-translucent"/);
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.background_color, '#06060c');
  assert.equal(manifest.theme_color, '#06060c');
});

test('escuro definitivo: preferência antiga ignorada e barra do sistema escura', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /function setAppTheme\(/);
  assert.match(html, /document\.body\.classList\.remove\('theme-light'\)/);
  assert.match(html, /localStorage\.removeItem\('map_pro_theme'\)/);
  assert.match(html, /metaCor\.setAttribute\('content', '#06060c'\)/);
});

test('splash crítico pinta antes dos scripts e CSS pesados', () => {
  const html = read('index.html');
  const splash = html.indexOf('id="ob-splash"');
  assert.ok(splash > 0 && splash < 20000, 'splash precisa nascer nos primeiros KB: ' + splash);
  assert.ok(splash < html.indexOf('FIREBASE via REST'), 'Firebase depois do splash');
  assert.ok(splash < html.indexOf('--bg-primary'), 'CSS pesado depois do splash');
  assert.ok(html.indexOf('<meta charset=') < 1024, 'charset no início do documento');
  // CSS do splash já vem no crítico, sem reiniciar a animação depois.
  assert.equal((html.match(/#ob-splash-name \{/g) || []).length, 1);
  assert.match(html, /body\{visibility:hidden/);
  assert.match(html, /#ob-splash\{visibility:visible!important;background:#06060c;\}/);
});

test('SW entrega o shell em cache na hora e avisa se o HTML mudou', () => {
  const sw = read('sw.js');
  const html = read('index.html');
  assert.match(sw, /map-music-shell-v9/);
  assert.doesNotMatch(sw, /NETWORK_TIMEOUT_MS/);
  assert.match(sw, /request\.mode === 'navigate'/);
  assert.match(sw, /if \(isNavigation && cached\)/);
  assert.match(sw, /SHELL_ATUALIZADO/);
  assert.match(html, /SHELL_ATUALIZADO/);
  assert.match(html, /map_shell_reload_v1/);
  // Recarregar só quando seguro: fora de show/sala/rascunho/edição.
  assert.match(html, /function _mmSeguroRecarregar\(\)/);
  assert.match(html, /performance-mode/);
  assert.match(html, /if \(window\._emSala\) return false;/);
});
