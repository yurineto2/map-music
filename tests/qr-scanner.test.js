'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

test('scanner não exige BarcodeDetector (Safari/iOS não tem)', () => {
  // O defeito: a porta de entrada recusava quem não tinha BarcodeDetector,
  // então no iPhone o botão não abria câmera nenhuma.
  assert.doesNotMatch(html, /if \(!\('BarcodeDetector' in window\)/);
  assert.match(html, /if \('BarcodeDetector' in window\)/);
  assert.match(html, /_redeCarregarJsQr\(\)/);
});

test('fallback jsQR decodifica no aparelho e é cacheado pelo SW', () => {
  assert.match(html, /https:\/\/cdn\.jsdelivr\.net\/npm\/jsqr@1\.4\.0\/dist\/jsQR\.min\.js/);
  assert.match(html, /window\.jsQR\(img\.data, img\.width, img\.height/);
  assert.match(html, /getImageData\(0, 0, canvas\.width, canvas\.height\)/);
  assert.match(sw, /https:\/\/cdn\.jsdelivr\.net/);
});

test('câmera traseira via getUserMedia, com alternativa sem facingMode', () => {
  assert.match(html, /getUserMedia\(\{\s*video: \{ facingMode: \{ ideal: 'environment' \} \}, audio: false\s*\}\)/);
  assert.match(html, /getUserMedia\(\{ video: true, audio: false \}\)/);
  assert.match(html, /video\.setAttribute\('playsinline', ''\)/);
});

test('painel de câmera elegante com fechar e cancelar, nos dois lados', () => {
  assert.match(html, /id="rede-scan-painel" class="rede-scan-painel"/);
  assert.match(html, /id="rede-scan-video" class="rede-scan-video" playsinline muted autoplay/);
  assert.match(html, /onclick="redePararScan\(true\)" aria-label="Fechar câmera"/);
  assert.match(html, /Cancelar e colar o código/);
  assert.match(html, /redeEscanearQr\('rede-resposta-codigo','rede-host-status'\)/);
  assert.match(html, /redeEscanearQr\('rede-convite-recebido','rede-entrar-status'\)/);
  // Colar código continua sempre visível como alternativa.
  assert.match(html, /id="rede-resposta-codigo"[^>]*placeholder="Cole aqui o código de resposta"/);
  assert.match(html, /id="rede-convite-recebido"[^>]*placeholder="Cole aqui o código de convite"/);
});

test('QR lido preenche o campo e avisa; fechar modal para a câmera', () => {
  assert.match(html, /campo\.value = lido;/);
  assert.match(html, /QR lido! Agora toque no botão para continuar\./);
  const fechar = html.slice(html.indexOf('function fecharModal()'));
  assert.match(fechar.slice(0, 600), /redePararScan\(\)/);
});

test('erros da câmera viram mensagem clara em pt-BR, nunca silêncio', () => {
  const inicio = html.indexOf('function _redeScanMensagemErro(e)');
  const fim = html.indexOf('function _redeScanAvisar');
  assert.ok(inicio > 0 && fim > inicio);
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(html.slice(inicio, fim), ctx);
  assert.match(ctx._redeScanMensagemErro({ name: 'NotAllowedError' }), /Permissão da câmera negada/);
  assert.match(ctx._redeScanMensagemErro({ name: 'SecurityError' }), /Permissão da câmera negada/);
  assert.match(ctx._redeScanMensagemErro({ name: 'NotFoundError' }), /Nenhuma câmera encontrada/);
  assert.match(ctx._redeScanMensagemErro({ name: 'NotReadableError' }), /câmera está ocupada/);
  assert.match(ctx._redeScanMensagemErro(new Error('x')), /Não foi possível abrir a câmera/);
  assert.match(ctx._redeScanMensagemErro(null), /cole o código/i);
  // Todo caminho de falha avisa na tela (status + toast).
  assert.match(html, /function _redeScanAvisar\(idStatus, msg\)/);
  assert.match(html, /Câmera não suportada neste navegador/);
  assert.match(html, /Leitor de QR indisponível agora/);
});
