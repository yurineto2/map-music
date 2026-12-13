'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// Dimensões de um PNG ficam no chunk IHDR (bytes 16–24).
function pngSize(file) {
  const buffer = fs.readFileSync(path.join(root, file));
  assert.equal(buffer.toString('ascii', 1, 4), 'PNG', file + ' não é PNG');
  return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
}

test('manifest atende aos critérios de instalabilidade do Chrome', () => {
  // Os PNGs são gerados pelo script (mesmo passo do predeploy do hosting).
  execFileSync(process.execPath, [path.join(root, 'scripts', 'generate-icons.js')]);
  const manifest = JSON.parse(read('manifest.json'));
  assert.ok(manifest.name && manifest.short_name);
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.ok(['standalone', 'minimal-ui'].includes(manifest.display));
  assert.ok(manifest.theme_color && manifest.background_color);
  assert.equal(manifest.prefer_related_applications, false);

  const declared = manifest.icons.map((icon) => icon.sizes + ' ' + icon.purpose);
  assert.ok(declared.includes('192x192 any'), 'falta ícone 192x192');
  assert.ok(declared.includes('512x512 any'), 'falta ícone 512x512');
  assert.ok(declared.includes('512x512 maskable'), 'falta ícone maskable');

  for (const icon of manifest.icons) {
    const [width, height] = icon.sizes.split('x').map(Number);
    assert.deepEqual(pngSize(icon.src.replace(/^\//, '')), [width, height],
      icon.src + ' não tem o tamanho declarado');
  }
});

test('index linka o manifest, registra o SW sem depender de push e captura o prompt', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="manifest" href="\/manifest\.json">/);
  assert.match(html, /navigator\.serviceWorker\.register\('\/sw\.js', \{ scope: '\/' \}\)/);
  assert.match(html, /addEventListener\('beforeinstallprompt'/);
  assert.match(html, /addEventListener\('appinstalled'/);
});

test('service worker tem fetch network-first e o hosting não ignora os arquivos da PWA', () => {
  const sw = read('sw.js');
  assert.match(sw, /addEventListener\('fetch'/);
  assert.match(sw, /request\.mode === 'navigate'/);

  const firebase = JSON.parse(read('firebase.json'));
  const ignore = firebase.hosting.ignore.join(' ');
  for (const file of ['manifest.json', 'sw.js', 'icons']) {
    assert.ok(!ignore.includes(file), file + ' não pode estar no ignore do hosting');
  }
  const headerSources = (firebase.hosting.headers || []).map((entry) => entry.source);
  assert.ok(headerSources.includes('/sw.js'));
  assert.ok(headerSources.includes('/manifest.json'));
});
