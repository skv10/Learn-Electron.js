// CommonJS module: exports via `module.exports`
// The Electron main process has traditionally used CommonJS, and
// preload scripts in a sandboxed renderer MUST be CommonJS.

function add(a, b) {
  return a + b;
}

function multiply(a, b) {
  return a * b;
}

module.exports = { add, multiply };
