// =============================================================
// RENDERER (web page) code. This is where your Angular app will live.
// It is plain browser JavaScript: no require, no fs, no process.
// =============================================================
const windowName = new URLSearchParams(location.search).get('name');
document.getElementById('title').textContent = `Window ${windowName}`;

// 1. Show what the preload exposed
const info = window.processInfo;
const rows = [
  ['process type', info.type],
  ['renderer PID', info.pid],
  ['sandboxed', info.sandboxed],
  ['contextIsolated', info.contextIsolated],
  ['Electron', info.versions.electron],
  ['Chrome', info.versions.chrome],
  ['Node (in main)', info.versions.node],
];
document.getElementById('info').innerHTML = rows
  .map(([k, v]) => `<tr><th>${k}</th><td class="mono">${v}</td></tr>`)
  .join('');

// 2. Prove the page has no Node.js access
const checks = [
  ['typeof require', typeof require, 'undefined'],
  ['typeof process', typeof process, 'undefined'],
  ['typeof secretInsidePreload', typeof secretInsidePreload, 'undefined'],
  ['typeof window.processInfo', typeof window.processInfo, 'object'],
  ['typeof document', typeof document, 'object'],
];
document.getElementById('checks').innerHTML = checks
  .map(([expr, actual, expected]) => {
    const cls = actual === expected ? 'ok' : 'err';
    return `<tr><th class="mono">${expr}</th><td class="mono ${cls}">${actual}</td></tr>`;
  })
  .join('');

// This shows up in the TERMINAL because main.js forwards console messages
console.log(`page loaded. pid=${info.pid}, require is ${typeof require}`);
