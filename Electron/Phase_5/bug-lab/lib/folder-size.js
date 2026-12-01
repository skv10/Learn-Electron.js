// =============================================================
// Adds up the size of every file in a folder (and its sub-folders).
// Used by the "Measure folder" button (lesson 01) and by
// tests/unit/folder-size.test.mjs (lesson 03).
//
// 🐞 BUG 2 lives in this file. It's an ASYNC bug: no error, no crash,
//    just a wrong answer. Stepping through it in the debugger shows you
//    the order things really happen in.
// =============================================================
const fs = require('node:fs');
const path = require('node:path');

/**
 * @param {string} dir
 * @returns {Promise<{ bytes: number, files: number }>}
 */
async function folderSize(dir) {
  let bytes = 0;
  let files = 0;
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });

  entries.forEach(async (entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = await folderSize(full);
      bytes += sub.bytes;
      files += sub.files;
    } else {
      const stat = await fs.promises.stat(full);
      bytes += stat.size;
      files += 1;
    }
  });

  return { bytes, files };
}

module.exports = { folderSize };
