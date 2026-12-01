// =============================================================
// Which crash dumps are on disk? (lesson 06)
//
//   npm run crashes                  Bug Lab
//   npm run crashes -- "Angular Desk"
//
// crashReporter writes minidumps to app.getPath('crashDumps'), which is
// <userData>\Crashpad by default. Crashpad keeps:
//   reports\*.dmp   the dumps themselves (one per crash)
//   metadata, settings.dat, attachments\   its own bookkeeping
// =============================================================
import fs from 'node:fs';
import path from 'node:path';

const appName = process.argv[2] ?? 'Bug Lab';
// A path instead of a name = that userData folder (e.g. one kept by E2E_KEEP_DATA=1).
const userData = /[\/]/.test(appName) ? appName : path.join(process.env.APPDATA ?? '', appName);
const dir = path.join(userData, 'Crashpad');

if (!fs.existsSync(dir)) {
  console.log(`No Crashpad folder yet: ${dir}\n(It appears the first time the app runs with crashReporter.start().)`);
  process.exit(0);
}
const dumps = fs
  .readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith('.dmp'))
  .map((e) => {
    const file = path.join(e.parentPath, e.name);
    const stat = fs.statSync(file); // (don't spread a Stats object: mtime & co. are getters and get lost)
    return { file, size: stat.size, mtime: stat.mtime, mtimeMs: stat.mtimeMs };
  })
  .sort((a, b) => b.mtimeMs - a.mtimeMs);

console.log(`${dumps.length} dump(s) in ${dir}\n`);
for (const d of dumps) {
  // The process type is written into the dump: "browser" = main, "renderer" = a page.
  const head = fs.readFileSync(d.file).toString('latin1');
  const type = head.match(/ptype[^a-z]*(browser|renderer|gpu-process|utility)/)?.[1] ?? '?';
  console.log(`${d.mtime.toLocaleString().padEnd(22)} ${String(Math.round(d.size / 1024)).padStart(5)} KB  ${type.padEnd(9)} ${path.basename(d.file)}`);
}
if (dumps.length) {
  console.log('\nOpen a .dmp in Visual Studio or WinDbg; you need Electron\'s symbols to see function names (lesson 06).');
}
