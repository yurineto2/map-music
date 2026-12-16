// Botão de troca de tom menor (2026-12-15).
// Causa: a cápsula TOM tinha padding/gaps grandes e botões de 44px,
// ocupando espaço demais na toolbar e competindo com a cifra.
// Melhoria: cápsula compacta e elegante, −/+ ainda com 40px de toque.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('TOM compacto: cápsula menor, toque confortável', () => {
  assert.match(html, /\.toolbar-central \{ display: flex; align-items: center; gap: 10px; margin-bottom: 14px;/);
  assert.match(html, /\.tom-btn \{ width:40px; height:40px; min-width:40px; padding:0;/);
  assert.match(html, /\.tool-group \{ display: flex; align-items: center; gap: 2px;[^}]*padding: 2px 8px 2px 12px;/);
  // Mobile não volta a inflar a cápsula.
  assert.match(html, /\.tool-group \{ padding: 2px 6px 2px 10px; gap: 1px;/);
  assert.doesNotMatch(html, /\.tool-group \{[^}]*padding: 8px 20px;/);
  assert.doesNotMatch(html, /\.tom-btn \{ width:44px;/);
});

test('TOM funciona e vizinhos intactos', () => {
  assert.match(html, /<span style="font-size:9px;[^>]*>TOM<\/span>/);
  assert.match(html, /<button type="button" class="tom-btn" onclick="transposeAll\(-1\)" aria-label="Diminuir tom"/);
  assert.match(html, /<span id="trans-val" style="font-size:13px;[^>]*min-width:16px;[^>]*>0<\/span>/);
  assert.match(html, /<button type="button" class="tom-btn" onclick="transposeAll\(1\)" aria-label="Aumentar tom"/);
  assert.match(html, /id="btn-adicionar-parte"[^>]*min-height:44px[^>]*>\+ PARTE<\/button>/);
  assert.match(html, /id="metro-fab-btn"[^>]*width:44px;height:44px;min-width:44px/);
  assert.match(html, /id="cifra-cabecalho"/);
  // Visitante continua sem TOM/+PARTE mortos.
  assert.match(html, /body\.viewer-mode \.toolbar-central \.tool-group,\s+body\.viewer-mode #btn-adicionar-parte,[\s\S]{0,60}?display:none !important; \}/);
});
