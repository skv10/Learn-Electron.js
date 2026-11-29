// =============================================================
// A tiny update server for lesson 07
// Run: npm run update:serve            (serves dist/update-v2)
//      node scripts/update-server.mjs <folder> [port]
//
// electron-updater's "generic" provider needs nothing but static files:
//   latest.yml                      ← "the newest version is X, here's its file + sha512"
//   packaging-lab-setup-X.exe       ← the installer it downloads
//   packaging-lab-setup-X.exe.blockmap (for differential downloads)
// So in production this can be ANY static host: S3, Azure Blob, nginx,
// GitHub Releases... This script just logs every request so you can watch
// the conversation between the app and the server.
// =============================================================
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'dist/update-v2');
const port = Number(process.argv[3] ?? 8765);

if (!fs.existsSync(path.join(root, 'latest.yml'))) {
  console.error(`No latest.yml in ${root}\nBuild the new version first: npm run update:v2`);
  process.exit(1);
}
const latest = fs.readFileSync(path.join(root, 'latest.yml'), 'utf8');
console.log(`Serving ${root}`);
console.log(`Offering version ${/^version: (.+)$/m.exec(latest)?.[1]} at http://127.0.0.1:${port}/\n`);

http
  .createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    const file = path.join(root, name);
    const time = new Date().toLocaleTimeString();

    // Only serve files directly inside the folder (no ../ tricks)
    if (!name || path.dirname(file) !== root || !fs.existsSync(file)) {
      console.log(`${time}  404  ${req.method} /${name}`);
      res.writeHead(404).end('not found');
      return;
    }
    const size = fs.statSync(file).size;
    console.log(`${time}  200  ${req.method} /${name}  (${(size / 1024 / 1024).toFixed(1)} MB)`);
    res.writeHead(200, {
      'Content-Length': size,
      'Content-Type': name.endsWith('.yml') ? 'text/yaml' : 'application/octet-stream',
      // latest.yml must never be cached, or clients won't see new releases
      'Cache-Control': name.endsWith('.yml') ? 'no-cache' : 'public, max-age=3600',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, '127.0.0.1');
