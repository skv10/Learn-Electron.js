// =============================================================
// Unit tests for bug-lab/lib/window-state.js (lesson 03)
//
// restoreBounds() needs the list of displays, which normally comes from
// Electron's `screen` module. Because main.js passes that list IN, the test
// just makes one up. No Electron, no mocking library: plain data.
// =============================================================
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { restoreBounds } from '../../bug-lab/lib/window-state.js';

const SIZE = { width: 1100, height: 860 };
// Two fake monitors side by side, like screen.getAllDisplays().map(d => d.workArea)
const LAPTOP = { x: 0, y: 0, width: 1920, height: 1040 };
const MONITOR = { x: 1920, y: 0, width: 2560, height: 1400 };

describe('restoreBounds()', () => {
  test('first start (nothing saved): default size, no position', () => {
    assert.deepEqual(restoreBounds(null, [LAPTOP], SIZE), SIZE);
  });

  test('a window that fits is restored exactly', () => {
    const saved = { x: 100, y: 50, width: 800, height: 600 };
    assert.deepEqual(restoreBounds(saved, [LAPTOP, MONITOR], SIZE), saved);
  });

  test('a window on the 2nd monitor stays there', () => {
    const saved = { x: 2200, y: 100, width: 1200, height: 900 };
    assert.deepEqual(restoreBounds(saved, [LAPTOP, MONITOR], SIZE), saved);
  });

  test('2nd monitor unplugged: no position, so Electron centres it on the laptop', () => {
    const saved = { x: 2200, y: 100, width: 1200, height: 900 };
    assert.deepEqual(restoreBounds(saved, [LAPTOP], SIZE), { width: 1200, height: 900 });
  });

  test('too big for the screen: shrunk to fit', () => {
    const saved = { x: 0, y: 0, width: 3000, height: 2000 };
    assert.deepEqual(restoreBounds(saved, [LAPTOP], SIZE), { x: 0, y: 0, width: 1920, height: 1040 });
  });

  test('half off the right edge: pushed back inside', () => {
    const saved = { x: 1500, y: 300, width: 800, height: 600 };
    // centre (1900, 600) is still on the laptop → x moves left to 1920 - 800
    assert.deepEqual(restoreBounds(saved, [LAPTOP], SIZE), { x: 1120, y: 300, width: 800, height: 600 });
  });

  test('a corrupt or hand-edited file is ignored', () => {
    for (const junk of [{}, { x: 'a', y: 0, width: 10, height: 10 }, { x: 0, y: 0, width: -5, height: 10 }, 'nope', 42]) {
      assert.deepEqual(restoreBounds(junk, [LAPTOP], SIZE), SIZE, JSON.stringify(junk));
    }
  });
});
