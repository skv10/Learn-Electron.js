// =============================================================
// Pretends to be a big dependency that is slow to load (lesson 01).
// Real examples: a PDF library, a big SDK, a date/i18n library with all
// locales, a database driver. ~400 ms of synchronous work at require() time.
//
// main.js loads it either at startup (--slow-start: the window waits for it)
// or lazily, the first time a button needs it.
// =============================================================
const started = performance.now();
let x = 0;
while (performance.now() - started < 400) x += Math.sqrt(x + 1); // "parsing 20 MB of JavaScript"

module.exports = {
  loadedInMs: Math.round(performance.now() - started),
  describe: () => 'heavy-module: a stand-in for a big library',
};
