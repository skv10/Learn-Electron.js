// =============================================================
// Restore the window where the user left it, but never off-screen.
// (A monitor that was unplugged since last time is a classic bug report:
//  "the app starts but I can't see the window".)
//
// This code NEEDS Electron data (the list of displays), but it doesn't
// import 'electron'. main.js calls screen.getAllDisplays() and passes the
// work areas IN. That's dependency injection, and it's why the unit tests
// in tests/unit/window-state.test.mjs can use fake displays without
// mocking Electron at all. No bug in this file.
// =============================================================

/**
 * @typedef {{ x: number, y: number, width: number, height: number }} Rect
 * @param {Rect | null | undefined} saved   bounds from last time (or nothing)
 * @param {Rect[]} workAreas                 screen.getAllDisplays().map(d => d.workArea)
 * @param {{ width: number, height: number }} size  default size for a first start
 * @returns {Rect | { width: number, height: number }}  no x/y = let Electron centre it
 */
function restoreBounds(saved, workAreas, size) {
  if (!isRect(saved) || workAreas.length === 0) return { ...size };

  // Which display holds the window's centre?
  const cx = saved.x + saved.width / 2;
  const cy = saved.y + saved.height / 2;
  const area = workAreas.find((a) => cx >= a.x && cx < a.x + a.width && cy >= a.y && cy < a.y + a.height);
  if (!area) return { width: Math.min(saved.width, workAreas[0].width), height: Math.min(saved.height, workAreas[0].height) };

  // Shrink to fit, then push back inside the display.
  const width = Math.min(saved.width, area.width);
  const height = Math.min(saved.height, area.height);
  const x = Math.min(Math.max(saved.x, area.x), area.x + area.width - width);
  const y = Math.min(Math.max(saved.y, area.y), area.y + area.height - height);
  return { x, y, width, height };
}

/** Saved files can be corrupt or hand-edited: check before trusting them. */
function isRect(value) {
  return (
    value != null &&
    ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(value[k])) &&
    value.width > 0 &&
    value.height > 0
  );
}

module.exports = { restoreBounds };
