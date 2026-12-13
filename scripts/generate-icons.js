#!/usr/bin/env node
'use strict';
/*
 * Gera os ícones do Map Music: letra "M" maiúscula bold em verde-menta
 * sobre fundo escuro com moldura fina arredondada, inspirada no ícone
 * do cabeçalho da tela Dicionário de Acordes — simples e elegante.
 *
 * Sem dependências (só a stdlib do Node): roda no predeploy do Firebase
 * Hosting (firebase.json) e também manualmente: node scripts/generate-icons.js
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const SIZE = 512;
const SS = 3; // supersampling
const BG_TOP = [9, 24, 19];
const BG_BOTTOM = [6, 6, 12]; // #06060c, fundo do app
const MINT = [46, 230, 168];
const MINT_DEEP = [10, 158, 110];
const BORDER = [29, 92, 70];

const lerp = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// Distância com sinal até um retângulo arredondado centrado em (256,256).
function sdRoundRect(x, y, half, radius) {
  const qx = Math.abs(x - 256) - (half - radius);
  const qy = Math.abs(y - 256) - (half - radius);
  const ax = Math.max(qx, 0);
  const ay = Math.max(qy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - radius;
}

// Distância de um ponto ao segmento (x1,y1)-(x2,y2).
function segDist(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

// "M" bold centrado: hastes de x=126..172 e 340..386, y=156..356;
// diagonais dos topos internos ao vértice (256,262), espessura 42.
function inM(x, y) {
  if (y < 156 || y > 356 || x < 126 || x > 386) return false;
  if (x <= 172 || x >= 340) return true; // hastes
  if (x <= 256) return segDist(x, y, 172, 156, 256, 262) <= 21;
  return segDist(x, y, 340, 156, 256, 262) <= 21;
}

function pixel(x, y, scale) {
  // fundo: gradiente vertical + brilho verde suave no centro
  let rgb = lerp(BG_TOP, BG_BOTTOM, y / SIZE);
  const d = Math.hypot(x - 256, y - 215) / (SIZE * 0.75);
  const glow = Math.max(0, 1 - d) ** 2 * 0.16;
  rgb = rgb.map((v, i) => Math.min(255, Math.round(v + MINT_DEEP[i] * glow)));

  // composição (moldura + M) escalada em torno do centro;
  // no maskable ela encolhe p/ caber na zona segura das máscaras
  const sx = 256 + (x - 256) / scale;
  const sy = 256 + (y - 256) / scale;

  // moldura fina arredondada, como o ícone do cabeçalho e os painéis
  if (Math.abs(sdRoundRect(sx, sy, 228, 96)) < 1.8) rgb = BORDER;

  // letra "M" geométrica: duas hastes verticais + duas diagonais grossas
  // até o vértice central (sem depender de fonte externa)
  if (inM(sx, sy)) rgb = MINT;
  return rgb;
}

function render(size, scale) {
  const big = size * SS;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < SS; j++) {
        for (let i = 0; i < SS; i++) {
          const px = ((x * SS + i + 0.5) / big) * SIZE;
          const py = ((y * SS + j + 0.5) / big) * SIZE;
          const [pr, pg, pb] = pixel(px, py, scale);
          r += pr; g += pg; b += pb;
        }
      }
      const n = SS * SS;
      row[1 + x * 3] = Math.round(r / n);
      row[2 + x * 3] = Math.round(g / n);
      row[3 + x * 3] = Math.round(b / n);
    }
    rows.push(row);
  }
  return encodePng(size, size, Buffer.concat(rows));
}

// --- PNG mínimo (RGB, sem filtro) usando zlib da stdlib ---
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(width, height, rawRows) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(rawRows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function main() {
  const dir = path.join(__dirname, '..', 'icons');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'icon-512.png'), render(512, 1.0));
  fs.writeFileSync(path.join(dir, 'icon-192.png'), render(192, 1.0));
  fs.writeFileSync(path.join(dir, 'apple-touch-icon.png'), render(192, 1.0));
  // maskable: símbolo menor, com margem segura p/ máscaras circulares
  fs.writeFileSync(path.join(dir, 'icon-maskable-512.png'), render(512, 0.78));
  console.log('ícones gerados em', dir);
}

if (require.main === module) main();
