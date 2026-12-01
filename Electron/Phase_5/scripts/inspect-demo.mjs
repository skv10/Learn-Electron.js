// =============================================================
// What a debugger REALLY does (lesson 01)
//
//   npm run inspect-demo
//
// VS Code, Chrome's chrome://inspect and WebStorm all do the same 5 things
// when you debug the main process. This script does them by hand, so you
// can see there's no magic:
//
//   1. start Electron with --inspect-brk=PORT (main pauses before line 1)
//   2. read the WebSocket URL Electron prints on stderr
//   3. connect and speak the Chrome DevTools Protocol (CDP): JSON messages
//   4. set a breakpoint, run, wait for "Debugger.paused"
//   5. read variables, step over lines, resume
//
// It stops in bug-lab/lib/stats.js and shows you BUG 1 in the variables.
// Uses Node's built-in WebSocket (Node 22+); nothing to install.
// =============================================================
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronExe = createRequire(import.meta.url)('electron');
const PORT = 9230; // not 9229, so it doesn't clash with a debug session you have open
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'bug-lab-inspect-'));
const say = (...args) => console.log(...args);

// ---- 1. Start Electron, paused ----
say(`\n① electron --inspect-brk=${PORT} .`);
const child = spawn(electronExe, [`--inspect-brk=${PORT}`, '.'], {
  cwd: ROOT,
  env: { ...process.env, BUG_LAB_USER_DATA: userData },
  stdio: ['ignore', 'ignore', 'pipe'],
});

// ---- 2. "Debugger listening on ws://127.0.0.1:9230/<uuid>" ----
const wsUrl = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Electron did not print a debugger URL')), 20_000);
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    const match = chunk.match(/ws:\/\/[^\s]+/);
    if (match) {
      clearTimeout(timer);
      resolve(match[0]);
    }
  });
});
say(`② Electron printed: Debugger listening on ${wsUrl}`);
say(`   (the same list is at http://127.0.0.1:${PORT}/json/list, which chrome://inspect reads)`);

// ---- 3. Connect, and a tiny CDP client: send(method, params) → result ----
const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let nextId = 1;
const pending = new Map();
const listeners = new Map();
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  } else if (msg.method) {
    listeners.get(msg.method)?.shift()?.(msg.params); // one-shot listeners
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const next = (event) =>
  new Promise((resolve) => {
    if (!listeners.has(event)) listeners.set(event, []);
    listeners.get(event).push(resolve);
  });
say('③ connected. From here on it is all JSON messages like {"id":1,"method":"Debugger.enable"}');

try {
  // ---- 4. Breakpoint + run ----
  await send('Runtime.enable');
  await send('Debugger.enable');
  // Line numbers in CDP start at 0: lineNumber 19 = line 20 in the editor,
  // `const pieces = text.split(' ');`. urlRegex also matches files that
  // haven't loaded yet: stats.js is only required a moment later.
  const { breakpointId } = await send('Debugger.setBreakpointByUrl', {
    urlRegex: String.raw`lib[\\/]stats\.js$`,
    lineNumber: 19,
  });
  say(`④ breakpoint set in bug-lab/lib/stats.js:20 (${breakpointId})`);

  // --inspect-brk paused main before its first line. Let it go.
  const firstPause = next('Debugger.paused');
  await send('Runtime.runIfWaitingForDebugger');
  const start = await firstPause;
  // The very first pause is inside Electron's own startup code (it has no file URL).
  say(`   paused before main.js even started (reason: ${start.reason}): that is what --inspect-brk does`);
  await send('Debugger.resume');

  // Wait for the app to be ready, then call summarize() INSIDE main, like a
  // click on "Count words" would. includeCommandLineAPI gives us require().
  await new Promise((r) => setTimeout(r, 1500));
  const atBreakpoint = next('Debugger.paused');
  const evaluation = send('Runtime.evaluate', {
    expression: `require(${JSON.stringify(path.join(ROOT, 'bug-lab', 'lib', 'stats.js'))}).summarize('  Debugging   is fun ')`,
    includeCommandLineAPI: true,
    returnByValue: true,
  });
  const paused = await atBreakpoint;
  const frame = paused.callFrames[0];
  say(`\n⑤ PAUSED in ${frame.functionName}() at stats.js:${frame.location.lineNumber + 1}  (reason: ${paused.reason})`);

  // Read the local variables: what VS Code shows in its VARIABLES panel.
  const local = frame.scopeChain.find((s) => s.type === 'local');
  const { result: props } = await send('Runtime.getProperties', { objectId: local.object.objectId, ownProperties: true });
  for (const p of props) say(`   ${p.name.padEnd(7)} = ${p.value?.description ?? p.value?.value ?? JSON.stringify(p.value?.value)}`);
  say('   (pieces and words are still undefined: line 20 has not run yet)');

  // Step over twice and look at `pieces` and `words`: the WATCH panel.
  const evalHere = async (expression) => {
    const { result } = await send('Debugger.evaluateOnCallFrame', {
      callFrameId: (await current).callFrames[0].callFrameId,
      expression,
      returnByValue: true,
    });
    return JSON.stringify(result.value);
  };
  let current = next('Debugger.paused');
  await send('Debugger.stepOver'); // F10
  say(`   F10 → line ${(await current).callFrames[0].location.lineNumber + 1}: pieces = ${await evalHere('pieces')}`);
  current = next('Debugger.paused');
  await send('Debugger.stepOver');
  say(`   F10 → line ${(await current).callFrames[0].location.lineNumber + 1}: words  = ${await evalHere('words')}   ← 3 real words, see BUG 1?`);

  // ---- Resume (F5) and collect the function's result ----
  await send('Debugger.removeBreakpoint', { breakpointId });
  await send('Debugger.resume');
  const { result } = await evaluation;
  say(`\n   resumed (F5). summarize() returned ${JSON.stringify(result.value)}`);
  say('\nThat was the whole protocol. VS Code sends the same messages when you press F9, F10 and F5.\n');
} finally {
  ws.close();
  child.kill();
  setTimeout(() => fs.rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }), 500);
}
