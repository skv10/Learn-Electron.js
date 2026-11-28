// =============================================================
// Draws small icons in code, so the exercises need no .png/.ico files.
//
// In a real app you ship real icon files (Phase 4: packaging):
//   Windows tray: a 16x16 + 32x32 .ico, or a PNG with an @2x version
//   macOS tray:   a black "Template" PNG, so macOS can recolour it
//   Linux tray:   a 22x22 or 24x24 PNG
// and load them with nativeImage.createFromPath(path.join(__dirname, 'icon.png')).
// =============================================================
const { nativeImage } = require('electron');

const COLORS = {
  blue: [122, 162, 247],
  green: [158, 206, 106],
  yellow: [224, 175, 104],
  red: [247, 118, 142],
  grey: [154, 156, 181],
};

/**
 * A filled circle (optionally with a ring) as a NativeImage.
 * @param {keyof COLORS | [number, number, number]} color
 * @param {number} size  pixels (16 for a tray icon, 64+ for notifications)
 */
function circleIcon(color = 'blue', size = 32, { ring = false } = {}) {
  const [r, g, b] = Array.isArray(color) ? color : COLORS[color];
  // Raw pixels, 4 bytes each. On Windows/macOS the order is B, G, R, A.
  const buf = Buffer.alloc(size * size * 4);
  const c = (size - 1) / 2;
  const radius = size / 2 - 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c);
      // 1px of anti-aliasing at the edge, so it doesn't look jagged
      let alpha = Math.max(0, Math.min(1, radius - d + 0.5));
      if (ring && d < radius * 0.55) alpha *= 0.25; // hollow centre
      const i = (y * size + x) * 4;
      buf[i] = b;
      buf[i + 1] = g;
      buf[i + 2] = r;
      buf[i + 3] = Math.round(alpha * 255);
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

module.exports = { circleIcon, COLORS };
