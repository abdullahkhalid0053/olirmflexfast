'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Precompute CRC32 table
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function roundedRectSDF(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - hw + r;
  const dy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function blendPixel(buf, idx, r, g, b, a) {
  const sa = clamp(a, 0, 1);
  if (sa <= 0) return;
  const da = buf[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * sa + buf[idx] * da * (1 - sa)) / outA);
  buf[idx + 1] = Math.round((g * sa + buf[idx + 1] * da * (1 - sa)) / outA);
  buf[idx + 2] = Math.round((b * sa + buf[idx + 2] * da * (1 - sa)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

// 5x7 bitmap glyphs for "A" and "+"
const GLYPH_A = [
  '01110',
  '10001',
  '10001',
  '11111',
  '10001',
  '10001',
  '10001',
];

const GLYPH_PLUS = [
  '00000',
  '00100',
  '00100',
  '11111',
  '00100',
  '00100',
  '00000',
];

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = size;
  const radius = size * 0.22;
  const pad = size * 0.04;

  // Render indigo/royal-blue gradient rounded square + subtle chart bars + "A+" motif
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const idx = (y * size + x) * 4;

      const d = roundedRectSDF(px, py, size / 2, size / 2, size / 2 - pad, size / 2 - pad, radius);
      const cov = clamp(0.5 - d, 0, 1);
      if (cov <= 0) continue;

      // Diagonal gradient from Metronic brand (#5867dd) to deep indigo (#3640a8)
      const t = clamp((x + y) / (2 * size), 0, 1);
      const br = Math.round(92 * (1 - t) + 52 * t);
      const bg = Math.round(108 * (1 - t) + 64 * t);
      const bb = Math.round(230 * (1 - t) + 178 * t);
      blendPixel(rgba, idx, br, bg, bb, cov);

      // Subtle glossy highlight at top
      const topH = clamp(1 - py / (size * 0.55), 0, 1) * 0.14;
      if (topH > 0) blendPixel(rgba, idx, 255, 255, 255, topH * cov);

      // Bottom subtle chart bars (3 ascending bars representing absolutes/avg/goal)
      const barBaseY = size * 0.87;
      const bars = [
        { x0: 0.19, x1: 0.34, h: 0.11, color: [152, 185, 255], alpha: 0.55 },
        { x0: 0.425, x1: 0.575, h: 0.17, color: [110, 231, 183], alpha: 0.85 },
        { x0: 0.66, x1: 0.81, h: 0.24, color: [255, 255, 255], alpha: 0.92 },
      ];
      for (const bar of bars) {
        const bx0 = bar.x0 * scale;
        const bx1 = bar.x1 * scale;
        const by1 = barBaseY;
        const by0 = by1 - bar.h * scale;
        const bd = roundedRectSDF(
          px,
          py,
          (bx0 + bx1) / 2,
          (by0 + by1) / 2,
          (bx1 - bx0) / 2,
          (by1 - by0) / 2,
          Math.max(1, size * 0.03)
        );
        const bc = clamp(0.5 - bd, 0, 1);
        if (bc > 0) {
          blendPixel(rgba, idx, bar.color[0], bar.color[1], bar.color[2], bc * bar.alpha * cov);
        }
      }
    }
  }

  // Draw crisp "A+" in upper portion of icon
  const pixelScale = size <= 16 ? 1 : size <= 48 ? 3 : 8;
  const drawGlyph = (glyph, ox, oy, r, g, b) => {
    for (let gy = 0; gy < glyph.length; gy++) {
      for (let gx = 0; gx < glyph[gy].length; gx++) {
        if (glyph[gy][gx] !== '1') continue;
        for (let dy = 0; dy < pixelScale; dy++) {
          for (let dx = 0; dx < pixelScale; dx++) {
            const x = ox + gx * pixelScale + dx;
            const y = oy + gy * pixelScale + dy;
            if (x < 0 || x >= size || y < 0 || y >= size) continue;
            blendPixel(rgba, (y * size + x) * 4, r, g, b, 1);
          }
        }
      }
    }
  };

  if (size <= 16) {
    drawGlyph(GLYPH_A, 3, 2, 255, 255, 255);
    drawGlyph(GLYPH_PLUS, 9, 2, 110, 231, 183);
  } else if (size <= 48) {
    drawGlyph(GLYPH_A, 9, 7, 255, 255, 255);
    drawGlyph(GLYPH_PLUS, 26, 7, 110, 231, 183);
  } else {
    drawGlyph(GLYPH_A, 22, 18, 255, 255, 255);
    drawGlyph(GLYPH_PLUS, 68, 18, 110, 231, 183);
  }

  return encodePNG(size, size, rgba);
}

const outDir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(outDir, { recursive: true });

for (const size of [16, 48, 128]) {
  const png = renderIcon(size);
  const outPath = path.join(outDir, `icon${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
