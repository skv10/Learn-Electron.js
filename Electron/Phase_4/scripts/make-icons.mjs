// =============================================================
// Draws build/icon.png (512×512) in code, so this lab needs no image editor.
// Run: npm run icons
//
// electron-builder turns ONE large PNG into every format it needs:
//   Windows → .ico (16, 24, 32, 48, 64, 128, 256 px inside one file)
//   macOS   → .icns
//   Linux   → PNGs of several sizes
// Rules: square, at least 256×256 (512 or 1024 is better), transparent corners.
// A real app gets its icon from a designer; drop it in build/ with the same name.
// =============================================================
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 512;
const out = path.join(import.meta.dirname, '..', 'build', 'icon.png');

// ---- Draw: a blue rounded square with a light "package box" on it ----
const px = Buffer.alloc(SIZE * SIZE * 4); // RGBA
const set = (x, y, [r, g, b], a = 255) => {
  const i = (y * SIZE + x) * 4;
  px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
};
const BG = [122, 162, 247];
const BOX = [236, 238, 250];
const TAPE = [224, 175, 104];
const radius = 96;
const inRounded = (x, y, x0, y0, x1, y1, r) => {
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return Math.hypot(x - cx, y - cy) <= r;
};
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    if (!inRounded(x, y, 16, 16, SIZE - 16, SIZE - 16, radius)) continue; // transparent corner
    let color = BG;
    if (inRounded(x, y, 136, 150, 376, 390, 18)) color = BOX; // the box
    if (x >= 236 && x <= 276 && y >= 150 && y <= 270) color = TAPE; // tape on the lid
    if (y >= 196 && y <= 204 && x >= 136 && x <= 376) color = [180, 186, 214]; // lid line
    set(x, y, color);
  }
}

// ---- Encode as PNG (signature + IHDR + IDAT + IEND chunks) ----
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // colour type: RGBA
const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1)); // each row starts with filter byte 0
for (let y = 0; y < SIZE; y++) px.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(
  out,
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]),
);
console.log(`wrote ${out} (${SIZE}x${SIZE})`);
