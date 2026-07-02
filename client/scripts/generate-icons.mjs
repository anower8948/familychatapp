/**
 * Generates the PWA app icons (blue rounded square with a white chat bubble)
 * as real PNG files using only Node's built-in zlib — no image libraries.
 *
 * Run:  npm run icons   (from client/)
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

// ---- Minimal PNG encoder (RGBA, 8-bit) ------------------------------------

const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePNG(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  // Prefix each scanline with filter byte 0 (None)
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- Icon artwork ----------------------------------------------------------

/** Signed distance to a rounded rectangle centered at (cx, cy). */
function roundedRectSDF(x, y, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(x - cx) - (halfW - radius);
  const dy = Math.abs(y - cy) - (halfH - radius);
  const ax = Math.max(dx, 0);
  const ay = Math.max(dy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(dx, dy), 0) - radius;
}

function drawIcon(size) {
  const px = Buffer.alloc(size * size * 4);
  const s = size; // shorthand
  const bgRadius = s * 0.225; // squircle-ish corner

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;

      // Background: rounded square with vertical blue gradient
      const bg = roundedRectSDF(x, y, s / 2, s / 2, s / 2, s / 2, bgRadius);
      if (bg > 0) continue; // transparent corner
      const t = y / s;
      let r = Math.round(60 + 10 * t);
      let g = Math.round(160 - 40 * t);
      let b = 255;

      // Chat bubble: rounded rect + tail, drawn in white
      const bubble = roundedRectSDF(x, y, s * 0.5, s * 0.46, s * 0.27, s * 0.2, s * 0.13);
      // Tail: distance to a small circle placed bottom-left, clipped to a wedge
      const tailX = s * 0.33, tailY = s * 0.7;
      const inTail =
        Math.hypot(x - tailX, y - tailY) < s * 0.1 &&
        x < s * 0.42 && y > s * 0.56 && (y - tailY) > -(x - tailX) * 1.6;
      const inBubble = bubble < 0 || inTail;

      if (inBubble) {
        r = g = b = 255;
        // Three gray dots inside the bubble
        const dotY = s * 0.46;
        for (let d = 0; d < 3; d++) {
          const dotX = s * (0.38 + d * 0.12);
          if (Math.hypot(x - dotX, y - dotY) < s * 0.035) {
            r = 70; g = 150; b = 250;
          }
        }
      }

      // Simple edge antialias against transparency
      const alpha = bg > -1.5 ? Math.min(1, -bg / 1.5) : 1;
      px[i] = r;
      px[i + 1] = g;
      px[i + 2] = b;
      px[i + 3] = Math.round(255 * alpha);
    }
  }
  return encodePNG(s, s, px);
}

for (const size of [512, 192, 180]) {
  const file = join(outDir, `icon-${size}.png`);
  writeFileSync(file, drawIcon(size));
  console.log('wrote', file);
}
