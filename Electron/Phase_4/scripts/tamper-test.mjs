// =============================================================
// What the ASAR integrity fuse protects against (lesson 02)
// Run: npm run pack      (once)
//      npm run tamper-test
//
// Copies dist\win-unpacked to dist\tampered, changes ONE byte of a
// comment in main.js inside app.asar (what malware or a curious user could
// do to inject code), then starts the copy.
//
// With the fuse enableEmbeddedAsarIntegrityValidation on, electron.exe
// carries a hash of app.asar's header, and the header holds hashes of every
// file. The changed file no longer matches, so Electron refuses to run it.
// =============================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const src = path.join(root, 'dist', 'win-unpacked');
const dst = path.join(root, 'dist', 'tampered');
if (!fs.existsSync(path.join(src, 'resources', 'app.asar'))) {
  console.error('Run "npm run pack" first.');
  process.exit(1);
}

fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });

const asarFile = path.join(dst, 'resources', 'app.asar');
const bytes = fs.readFileSync(asarFile);
const at = bytes.indexOf('PACKAGING LAB: main process');
bytes[at] = 'X'.charCodeAt(0); // "PACKAGING" → "XACKAGING", inside a comment!
fs.writeFileSync(asarFile, bytes);
console.log(`Changed 1 byte of a COMMENT in main.js (offset ${at}) in ${asarFile}\n`);

const exe = fs.readdirSync(dst).find((f) => f.endsWith('.exe'));
console.log(`Starting ${exe}...\n`);
const run = spawnSync(path.join(dst, exe), { encoding: 'utf8', timeout: 20000 });
console.log((run.stdout + run.stderr).trim() || '(no output)');
console.log(`\nexit code: ${run.status ?? 'killed after 20 s (it started: is the fuse off?)'}`);
console.log('\n🧪 Now rebuild with enableEmbeddedAsarIntegrityValidation: false and run this again.');
