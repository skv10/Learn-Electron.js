// =============================================================
// Text statistics, used by the "Count words" button (lesson 01) and by
// the unit tests in tests/unit/stats.test.mjs (lesson 03).
//
// Why a separate file? main.js needs Electron to run, this file does not.
// Plain logic that doesn't import 'electron' can be unit-tested with plain
// Node in milliseconds, without starting a window.
//
// 🐞 BUG 1 lives in this file. Lesson 01 shows how to find it with a
//    breakpoint; lesson 03 shows how a unit test would have caught it.
// =============================================================

/**
 * @param {string} text
 * @returns {{ chars: number, words: number, lines: number }}
 */
function summarize(text) {
  const chars = text.length;
  const lines = text === '' ? 0 : text.split('\n').length;
  const pieces = text.split(' ');
  const words = pieces.length;
  return { chars, words, lines };
}

module.exports = { summarize };
