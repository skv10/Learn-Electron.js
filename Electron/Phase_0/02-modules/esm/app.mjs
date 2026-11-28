// =============================================================
// ES Modules: `import` / `export`
// - .mjs extension (or "type": "module" in package.json) enables ESM
// - __dirname does NOT exist -> rebuild it from import.meta.url
// - Can `import` CommonJS modules, too
// Run: npm run esm
// =============================================================
import greet, { add } from './math.mjs';
import cjsMath from '../commonjs/math.cjs'; // ESM can import CommonJS
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The ESM replacement for __dirname - you'll need this if your Electron
// main process is written as ESM.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('[ESM] greet("Electron")    =', greet('Electron'));
console.log('[ESM] add(10, 20)          =', add(10, 20));
console.log('[ESM] cjsMath.multiply(3,3)=', cjsMath.multiply(3, 3));
console.log('[ESM] rebuilt __dirname    =', path.basename(__dirname));

// Dynamic import - loads a module on demand (works in both systems)
const { multiply } = await import('../commonjs/math.cjs');
console.log('[ESM] dynamic import multiply(6,7) =', multiply(6, 7));

// 💡 KEY TAKEAWAY
// Angular code -> ESM (bundled by Angular CLI)
// Electron main -> CommonJS or ESM (your choice, be consistent)
// Electron preload (sandboxed) -> CommonJS
