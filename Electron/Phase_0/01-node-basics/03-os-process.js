// =============================================================
// 03 - `os` module and the `process` object
// Why it matters for Electron: detecting the platform (Windows menus
// differ from macOS), dev vs production mode (process.env), and
// reading command-line arguments.
// Run: npm run os
// Try also (PowerShell):  $env:APP_ENV="development"; npm run os
// =============================================================
const os = require('os');

console.log('--- os module ---');
console.log('platform :', os.platform());   // 'win32' | 'darwin' (mac) | 'linux'
console.log('arch     :', os.arch());       // 'x64' | 'arm64'
console.log('home dir :', os.homedir());
console.log('temp dir :', os.tmpdir());
console.log('CPUs     :', os.cpus().length);
console.log('free mem :', (os.freemem() / 1024 ** 3).toFixed(1), 'GB');

console.log('\n--- process object ---');
console.log('node version :', process.version);
console.log('process.platform:', process.platform); // same as os.platform()
console.log('cwd          :', process.cwd());       // where you RAN the command from
console.log('pid          :', process.pid);
console.log('argv         :', process.argv);        // [node path, script path, ...your args]

console.log('\n--- Environment variables ---');
// In Electron you'll often see: const isDev = !app.isPackaged
// or:                           const isDev = process.env.NODE_ENV === 'development'
const mode = process.env.APP_ENV || 'production';
console.log('APP_ENV =', mode);
console.log(mode === 'development' ? '→ would load http://localhost:4200' : '→ would load dist/index.html');

console.log('\n--- Platform-specific behaviour (very common in Electron) ---');
if (process.platform === 'darwin') {
  console.log('macOS: app keeps running when all windows close');
} else {
  console.log('Windows/Linux: quit the app when all windows close');
}

// process events - Electron has its own app events, but this is the Node basis
process.on('exit', (code) => console.log(`\nProcess exiting with code ${code}`));

// 🧪 TRY IT: run `node 01-node-basics/03-os-process.js --debug --port=4200`
// and parse argv into an object like { debug: true, port: '4200' }
