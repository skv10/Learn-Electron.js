// =============================================================
// Where are my logs? (lesson 05)
//
//   npm run logs                 Bug Lab's log
//   npm run logs -- "Angular Desk"   another app's log (its productName)
//   npm run logs -- "Bug Lab" 50     last 50 lines
//
// electron-log writes to <userData>/logs/main.log. On Windows userData is
// %APPDATA%\<productName>. This is the file you ask users to send you.
// =============================================================
import fs from 'node:fs';
import path from 'node:path';

const appName = process.argv[2] ?? 'Bug Lab';
const count = Number(process.argv[3] ?? 25);
// A path instead of a name = that userData folder (e.g. one kept by E2E_KEEP_DATA=1).
const userData = /[\/]/.test(appName) ? appName : path.join(process.env.APPDATA ?? '', appName);
const dir = path.join(userData, 'logs');

if (!fs.existsSync(dir)) {
  console.log(`No log folder yet: ${dir}\nStart the app once (npm start), then try again.`);
  process.exit(0);
}
for (const name of fs.readdirSync(dir)) {
  const { size, mtime } = fs.statSync(path.join(dir, name));
  console.log(`${name.padEnd(14)} ${String(size).padStart(9)} bytes   last written ${mtime.toLocaleString()}`);
}
const file = path.join(dir, 'main.log');
if (fs.existsSync(file)) {
  console.log(`\n── last ${count} lines of ${file} ──`);
  console.log(fs.readFileSync(file, 'utf-8').trimEnd().split(/\r?\n/).slice(-count).join('\n'));
}
