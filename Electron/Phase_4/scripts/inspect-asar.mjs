// =============================================================
// Look inside app.asar (lesson 02)
// Run: npm run asar:list            (after npm run pack)
//      npm run asar:list -- <path-to-app.asar>
//
// An ASAR is a simple archive: a JSON header (the file list with offsets)
// followed by all the files glued together. No compression and NO
// ENCRYPTION. Anyone can extract it with `npx @electron/asar extract`.
// So never put secrets (API keys, passwords) in your app's code.
// =============================================================
import * as asar from '@electron/asar';
import fs from 'node:fs';
import path from 'node:path';

const file = process.argv[2] ?? path.join('dist', 'win-unpacked', 'resources', 'app.asar');
if (!fs.existsSync(file)) {
  console.error(`Not found: ${file}\nRun "npm run pack" first.`);
  process.exit(1);
}

const entries = asar.listPackage(file, { isPack: false });
const files = entries.filter((e) => {
  const stat = asar.statFile(file, e.replace(/^[\\/]/, ''), false);
  return !('files' in stat); // directories have a `files` property
});

console.log(`\n${file}`);
console.log(`  ${(fs.statSync(file).size / 1024 / 1024).toFixed(2)} MB, ${files.length} files\n`);

// ---- Size per top-level folder (and per package in node_modules) ----
const groups = new Map();
for (const e of files) {
  const parts = e.split(/[\\/]/).filter(Boolean);
  const key = parts[0] === 'node_modules' ? `node_modules/${parts[1]}` : parts.length > 1 ? parts[0] + '/' : parts[0];
  const stat = asar.statFile(file, e.replace(/^[\\/]/, ''), false);
  const g = groups.get(key) ?? { size: 0, count: 0, unpacked: 0 };
  g.size += stat.size ?? 0;
  g.count++;
  if (stat.unpacked) g.unpacked++;
  groups.set(key, g);
}
console.log('  size      files  unpacked  path');
for (const [key, g] of [...groups].sort((a, b) => b[1].size - a[1].size)) {
  const kb = `${(g.size / 1024).toFixed(0)} KB`.padStart(8);
  console.log(`  ${kb}  ${String(g.count).padStart(5)}  ${String(g.unpacked || '').padStart(8)}  ${key}`);
}
console.log('\n  "unpacked" files are only LISTED in the archive; their bytes live in app.asar.unpacked\\');

// ---- Prove it isn't encrypted: read your own source code back out ----
// package.json inside the archive says which file is the entry point
const pkg = JSON.parse(asar.extractFile(file, 'package.json').toString('utf8'));
const mainFile = (pkg.main ?? 'index.js').replace(/^\.\//, '');
const main = asar.extractFile(file, mainFile).toString('utf8');
console.log(`\n  First lines of ${mainFile} (package.json "main"), read straight out of the archive:\n`);
console.log(
  main
    .split(/\r?\n/)
    .slice(0, 6)
    .map((l) => `    │ ${l}`)
    .join('\n'),
);
console.log('\n  → ASAR hides nothing. Treat everything you ship as public.\n');
