// =============================================================
// PHASE 6 · document statistics: the heavy job of the checkpoint
//
// Pure (no Electron, no Node APIs) so it can be unit-tested with Vitest
// AND run in a utilityProcess (analyze-worker.ts). For a few KB it's
// instant; for a 5 MB document it takes long enough to freeze main
// noticeably, which is why it runs in another process.
// =============================================================

export interface TextStats {
  chars: number;
  words: number;
  uniqueWords: number;
  lines: number;
  sentences: number;
  /** at 200 words per minute, rounded up */
  readingMinutes: number;
  /** the 5 most frequent words (case-insensitive), most frequent first */
  topWords: { word: string; count: number }[];
  /** how long the analysis itself took, in ms */
  tookMs: number;
}

export function analyzeText(text: string): TextStats {
  const started = performance.now();
  // \p{L} = any letter in any language, \p{N} = any digit. Apostrophes keep "don't" one word.
  const words = text.match(/[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu) ?? [];
  const counts = new Map<string, number>();
  for (const w of words) {
    const key = w.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const topWords = [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([word, count]) => ({ word, count }));

  return {
    chars: text.length,
    words: words.length,
    uniqueWords: counts.size,
    lines: text === '' ? 0 : text.split(/\r?\n/).length,
    sentences: (text.match(/[.!?]+(?=\s|$)/g) ?? []).length,
    readingMinutes: Math.ceil(words.length / 200),
    topWords,
    tookMs: Math.round(performance.now() - started),
  };
}
