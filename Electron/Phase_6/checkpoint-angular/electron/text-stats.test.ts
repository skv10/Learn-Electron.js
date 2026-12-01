// =============================================================
// PHASE 6 · unit tests for text-stats.ts (the utility process's job)
// Tested here as a plain function; the E2E test checks that it really
// runs in a separate process.
// =============================================================
import { describe, expect, it } from 'vitest';
import { analyzeText } from './text-stats';

describe('analyzeText()', () => {
  it('counts words, unique words, lines and sentences', () => {
    const s = analyzeText('The cat sat.\nThe cat ran! Did it?');
    expect(s).toMatchObject({ chars: 33, words: 8, uniqueWords: 6, lines: 2, sentences: 3, readingMinutes: 1 });
  });

  it('top words are case-insensitive, most frequent first, ties alphabetical', () => {
    const s = analyzeText('b a B c A b');
    expect(s.topWords).toEqual([
      { word: 'b', count: 3 },
      { word: 'a', count: 2 },
      { word: 'c', count: 1 },
    ]);
  });

  it('understands letters beyond English, digits and apostrophes', () => {
    const s = analyzeText("Größe café naïve 2026 don't");
    expect(s.words).toBe(5);
    expect(s.topWords.map((t) => t.word)).toContain("don't");
  });

  it('empty text is all zeros', () => {
    expect(analyzeText('')).toMatchObject({ chars: 0, words: 0, uniqueWords: 0, lines: 0, sentences: 0, readingMinutes: 0, topWords: [] });
  });

  it('a 1 MB document is analyzed correctly (and says how long it took)', () => {
    const text = 'lorem ipsum dolor sit amet. '.repeat(40_000); // ~1.1 MB
    const s = analyzeText(text);
    expect(s.words).toBe(200_000);
    expect(s.uniqueWords).toBe(5);
    expect(s.sentences).toBe(40_000);
    expect(s.tookMs).toBeGreaterThanOrEqual(0);
  });
});
