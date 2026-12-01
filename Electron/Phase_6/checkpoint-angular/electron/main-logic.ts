// =============================================================
// PHASE 5 · main-process logic that does NOT need Electron
//
// These used to live inside main.ts. Moved here, they can be unit-tested
// with Vitest in milliseconds (electron/main-logic.test.ts), without
// starting Electron. Rule of thumb: if a function only turns data into
// other data, it doesn't belong next to `new BrowserWindow()`.
//
// This file imports nothing from 'electron' (only a type, which vanishes).
// =============================================================
import type { LoadMode } from './electron-api';

export interface DocState {
  dirty: boolean;
  name: string | null;
}

/** "● notes.txt · Checkpoint: Editor [file]" */
export function windowTitle(doc: DocState, pageTitle: string, mode: LoadMode): string {
  const name = doc.name ?? 'Untitled';
  return `${doc.dirty ? '● ' : ''}${name} · ${pageTitle} [${mode}]`;
}

/** Phase 1 rule 3: validate what the renderer sends. Throws on bad input. */
export function checkContent(content: unknown, maxBytes = 5 * 1024 * 1024): string {
  if (typeof content !== 'string') throw new Error('Content must be text');
  if (Buffer.byteLength(content) > maxBytes) throw new Error(`Content is larger than ${maxBytes / 1024 / 1024} MB`);
  return content;
}

/**
 * The renderer's 'doc:state' message, made safe: anything unexpected
 * becomes "clean, untitled", and names are cut to 100 characters.
 */
export function parseDocState(state: unknown): DocState {
  const s = state as { dirty?: unknown; name?: unknown } | null;
  return {
    dirty: s?.dirty === true,
    name: typeof s?.name === 'string' && s.name.length > 0 ? s.name.slice(0, 100) : null,
  };
}
