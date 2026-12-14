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
  assert.match(html, /facingMode: \{ ideal: 'environment' \}/);
  assert.match(html, /\{ video: true, audio: false \}/);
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
  assert.match(ctx._redeScanMensagemErro({ name: 'NotFoundError' }), /Nenhuma câmera utilizável encontrada/);
  assert.match(ctx._redeScanMensagemErro({ name: 'NotReadableError' }), /câmera está ocupada/);
  assert.match(ctx._redeScanMensagemErro(new Error('x')), /Não foi possível abrir a câmera/);
  assert.match(ctx._redeScanMensagemErro(null), /cole o código/i);
  // Todo caminho de falha avisa na tela (status + toast).
  assert.match(html, /function _redeScanAvisar\(idStatus, msg\)/);
  assert.match(html, /Câmera ao vivo não suportada neste navegador/);
  assert.match(html, /Leitor de QR indisponível agora/);
});

test('tablet: câmera traseira alta resolução com alternativas e foco contínuo', () => {
  assert.match(html, /facingMode: \{ exact: 'environment' \}, width: \{ ideal: 1920 \}/);
  assert.match(html, /facingMode: \{ ideal: 'environment' \}, width: \{ ideal: 1280 \}/);
  assert.match(html, /getUserMedia\(tentativas\[i\]\)/);
  assert.match(html, /focusMode: 'continuous'/);
  assert.match(html, /rede-scan-guia/);
  assert.match(html, /Encaixe o QR inteiro dentro do quadrado verde/);
});

test('tablet: jsQR é reserva mesmo com BarcodeDetector e usa recorte central', () => {
  assert.match(html, /var temJsQr = await _redeCarregarJsQr\(\);/);
  assert.match(html, /catch \(e\) \{ detector = null; \}/);
  assert.match(html, /ciclo % 2 \? 'centro' : 'inteiro'/);
  assert.match(html, /function _redeScanDesenhar\(/);
  assert.match(html, /cdnjs\.cloudflare\.com\/ajax\/libs\/jsQR\/1\.4\.0\/jsQR\.min\.js/);
});

test('foto do QR decodifica no aparelho nos dois lados do fluxo', () => {
  assert.match(html, /onclick="redeFotoQr\('rede-resposta-codigo','rede-host-status'\)">Foto do QR/);
  assert.match(html, /onclick="redeFotoQr\('rede-convite-recebido','rede-entrar-status'\)">Foto do QR/);
  assert.match(html, /id="rede-scan-foto" accept="image\/\*" capture="environment"/);
  assert.match(html, /async function redeLerFotoQr\(input\)/);
  assert.match(html, /createImageBitmap\(arquivo, \{ imageOrientation: 'from-image' \}\)/);
  assert.match(html, /\['inteiro', 2048\], \['centro', 2048\]/);
  assert.match(html, /Não consegui ler o QR nesta foto/);
});

test('QR gerado maior e menos denso para câmera fraca de tablet', () => {
  assert.match(html, /Math\.min\(340, Math\.round\(\(window\.innerWidth \|\| 360\) \* 0\.82\)\)/);
  assert.match(html, /correctLevel: window\.QRCode\.CorrectLevel\.L/);
  assert.match(html, /width:min\(340px,82vw\) !important/);
  assert.match(html, /padding:16px/);
});

test('lanterna quando suportada e dica se não ler', () => {
  assert.match(html, /id="rede-scan-lanterna"/);
  assert.match(html, /caps\.torch/);
  assert.match(html, /advanced: \[\{ torch: _redeScanLanterna \}\]/);
  assert.match(html, /Ainda não leu: afaste um pouco/);
});
