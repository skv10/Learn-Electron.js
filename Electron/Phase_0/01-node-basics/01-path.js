// =============================================================
// 01 - The `path` module
// Why it matters for Electron: you'll constantly build paths to
// preload.js, index.html, icons, and user data folders. Never
// hard-code "\" or "/" - let `path` handle Windows vs Mac/Linux.
// Run: npm run path
// =============================================================
const path = require('path');

console.log('--- __dirname / __filename (CommonJS only) ---');
console.log('__dirname :', __dirname);   // folder of THIS file
console.log('__filename:', __filename);  // full path of THIS file

console.log('\n--- path.join (most used in Electron) ---');
// In Electron main.ts you'll write: path.join(__dirname, 'preload.js')
const preloadPath = path.join(__dirname, 'preload.js');
console.log('preload path:', preloadPath);

// '..' moves up a folder - like: path.join(__dirname, '../dist/app/browser/index.html')
const indexHtml = path.join(__dirname, '..', 'dist', 'app', 'browser', 'index.html');
console.log('index.html  :', indexHtml);

console.log('\n--- path.resolve (always returns an absolute path) ---');
console.log(path.resolve('some', 'relative', 'file.txt')); // based on current working dir

console.log('\n--- Taking a path apart ---');
const file = 'C:/projects/my-app/src/assets/logo.png';
console.log('basename :', path.basename(file));         // logo.png
console.log('name only:', path.basename(file, '.png')); // logo
console.log('extname  :', path.extname(file));          // .png
console.log('dirname  :', path.dirname(file));          // C:/projects/my-app/src/assets
console.log('parse    :', path.parse(file));

console.log('\n--- OS specifics ---');
console.log('separator:', JSON.stringify(path.sep)); // "\\" on Windows, "/" elsewhere

// 🧪 TRY IT: build a path to "../06-checkpoint/folder-summary.js" and
// check whether it exists using require('fs').existsSync(yourPath)
