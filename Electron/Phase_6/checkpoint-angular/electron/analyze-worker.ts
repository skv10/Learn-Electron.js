// =============================================================
// PHASE 6 · the utility process that analyzes documents (lesson 02)
//
// Compiled to dist-electron/analyze-worker.js and started by main.ts with
//   utilityProcess.fork(path.join(__dirname, 'analyze-worker.js'))
//
// A separate OS process: while it counts words in a 5 MB document, main
// keeps answering the menu, the tray, IPC and window events.
// =============================================================
import type { ParentPort } from 'electron';
import { analyzeText } from './text-stats';

// Electron adds process.parentPort in utility processes only.
const port = (process as NodeJS.Process & { parentPort: ParentPort }).parentPort;

port.on('message', ({ data }) => {
  try {
    port.postMessage({ ok: true, stats: analyzeText(String(data.text)) });
  } catch (err) {
    port.postMessage({ ok: false, error: String(err) });
  }
});
