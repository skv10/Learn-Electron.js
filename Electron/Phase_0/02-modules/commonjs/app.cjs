// =============================================================
// CommonJS: `require` / `module.exports`
// - Synchronous loading
// - __dirname and __filename are available
// - .cjs extension forces CommonJS regardless of package.json "type"
// Run: npm run cjs
// =============================================================
const { add, multiply } = require('./math.cjs');
const path = require('path');

console.log('[CommonJS] add(2, 3)      =', add(2, 3));
console.log('[CommonJS] multiply(4, 5) =', multiply(4, 5));
console.log('[CommonJS] __dirname      =', path.basename(__dirname));
