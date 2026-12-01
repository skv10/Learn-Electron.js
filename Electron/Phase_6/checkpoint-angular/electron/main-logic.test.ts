// =============================================================
// PHASE 5 · unit tests for main-logic.ts (lesson 03)
// Pure functions: data in, data out. No Electron, no mocks, ~5 ms.
// =============================================================
import { describe, expect, it } from 'vitest';
import { checkContent, parseDocState, windowTitle } from './main-logic';

describe('windowTitle()', () => {
  it('shows the name, the page and the mode', () => {
    expect(windowTitle({ dirty: false, name: 'notes.txt' }, 'Editor', 'file')).toBe('notes.txt · Editor [file]');
  });
  it('adds a dot for unsaved changes, and says Untitled without a name', () => {
    expect(windowTitle({ dirty: true, name: null }, 'Editor', 'dev')).toBe('● Untitled · Editor [dev]');
  });
});

describe('checkContent()', () => {
  it('accepts text', () => {
    expect(checkContent('hello')).toBe('hello');
  });
  it.each([undefined, null, 42, { text: 'x' }, ['x']])('rejects %o (not text)', (value) => {
    expect(() => checkContent(value)).toThrow('Content must be text');
  });
  it('rejects text over the limit, counting BYTES, not characters', () => {
    // '€' is 1 character but 3 bytes in UTF-8.
    expect(() => checkContent('€€', 5)).toThrow('larger than');
    expect(checkContent('€', 5)).toBe('€');
  });
});

describe('parseDocState(): never trust the renderer', () => {
  it('passes a normal state through', () => {
    expect(parseDocState({ dirty: true, name: 'a.txt' })).toEqual({ dirty: true, name: 'a.txt' });
  });
  it.each([null, undefined, 'dirty', 1, {}])('turns %o into a clean, untitled state', (junk) => {
    expect(parseDocState(junk)).toEqual({ dirty: false, name: null });
  });
  it('only `true` counts as dirty (not "yes", not 1)', () => {
    expect(parseDocState({ dirty: 'yes' }).dirty).toBe(false);
    expect(parseDocState({ dirty: 1 }).dirty).toBe(false);
  });
  it('cuts very long names to 100 characters', () => {
    expect(parseDocState({ name: 'x'.repeat(5000) }).name).toHaveLength(100);
  });
});
