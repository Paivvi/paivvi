import fs from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const t = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function insideRoundedRect(x, y, rx, ry, w, h, r) {
  if (x < rx || y < ry || x > rx + w || y > ry + h) return false;
  const cx = Math.min(Math.max(x, rx + r), rx + w - r);
  const cy = Math.min(Math.max(y, ry + r), ry + h - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function blend(px, i, r, g, b, a) {
  const alpha = a / 255;
  const inv = 1 - alpha;
  px[i] = Math.round(r * alpha + px[i] * inv);
  px[i + 1] = Math.round(g * alpha + px[i + 1] * inv);
  px[i + 2] = Math.round(b * alpha + px[i + 2] * inv);
  px[i + 3] = Math.min(255, Math.round(a + px[i + 3] * inv));
}

function makeIcon(size) {
  const px = Buffer.alloc(size * size * 4);
  const radius = size * 0.23;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!insideRoundedRect(x + 0.5, y + 0.5, 0, 0, size, size, radius)) continue;
      const t = (x + y) / (2 * size);
      const r = Math.round(16 + (5 - 16) * t);
      const g = Math.round(185 + (150 - 185) * t);
      const b = Math.round(129 + (105 - 129) * t);
      const i = (y * size + x) * 4;
      px[i] = r;
      px[i + 1] = g;
      px[i + 2] = b;
      px[i + 3] = 255;
    }
  }

  const barW = size * 0.115;
  const gap = size * 0.07;
  const totalW = barW * 3 + gap * 2;
  const startX = (size - totalW) / 2;
  const baseY = size * 0.72;
  const heights = [0.26, 0.4, 0.33];
  const barRadius = barW / 2;

  for (let index = 0; index < 3; index += 1) {
    const w = barW;
    const h = size * heights[index];
    const x0 = startX + index * (barW + gap);
    const y0 = baseY - h;
    for (let y = Math.floor(y0); y < Math.ceil(y0 + h); y += 1) {
      for (let x = Math.floor(x0); x < Math.ceil(x0 + w); x += 1) {
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        if (!insideRoundedRect(x + 0.5, y + 0.5, x0, y0, w, h, barRadius)) continue;
        blend(px, (y * size + x) * 4, 255, 255, 255, 245);
      }
    }
  }

  const dotR = size * 0.045;
  const dotCx = size * 0.73;
  const dotCy = size * 0.3;
  for (let y = Math.floor(dotCy - dotR); y <= Math.ceil(dotCy + dotR); y += 1) {
    for (let x = Math.floor(dotCx - dotR); x <= Math.ceil(dotCx + dotR); x += 1) {
      const dx = x + 0.5 - dotCx;
      const dy = y + 0.5 - dotCy;
      if (dx * dx + dy * dy > dotR * dotR) continue;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      blend(px, (y * size + x) * 4, 255, 255, 255, 235);
    }
  }

  return encodePng(size, size, px);
}

const outDir = path.join(process.cwd(), "public", "icons");
fs.mkdirSync(outDir, { recursive: true });

for (const size of [192, 512, 180]) {
  const file = size === 180 ? "apple-touch-icon.png" : `icon-${size}.png`;
  fs.writeFileSync(path.join(outDir, file), makeIcon(size));
  console.log(`Gerado public/icons/${file}`);
}
