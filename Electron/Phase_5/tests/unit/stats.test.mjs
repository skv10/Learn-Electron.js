// =============================================================
// Unit tests for bug-lab/lib/stats.js (lesson 03)
//
//   npm test                      all unit tests (≈ 0.1 s: no Electron!)
//   node --test --watch tests/unit/stats.test.mjs   re-run on every save
//
// stats.js is CommonJS (like main.js); this test is an ES module. Node
// lets an ES module import CommonJS directly: module.exports → the import.
// =============================================================
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../../bug-lab/lib/stats.js';

describe('summarize()', () => {
  // These pass even with BUG 1. A test suite that only checks the happy
  // path tells you very little: always add the awkward inputs.
  test('counts simple words', () => {
    assert.equal(summarize('hello world').words, 2);
  });

  test('counts characters and lines', () => {
    assert.deepEqual(
      { chars: summarize('a\nb').chars, lines: summarize('a\nb').lines },
      { chars: 3, lines: 2 },
    );
  });

  // The awkward inputs. `todo` = run and report, but don't fail the run.
  // Fix BUG 1, see them pass, then delete `{ todo: … }`.
  test('ignores repeated spaces', { todo: 'BUG 1' }, () => {
    assert.equal(summarize('one   two').words, 2);
  });

  test('ignores leading and trailing spaces', { todo: 'BUG 1' }, () => {
    assert.equal(summarize('  one two  ').words, 2);
  });

  test('a newline separates words too', { todo: 'BUG 1' }, () => {
    assert.equal(summarize('one\ntwo').words, 2);
  });

  test('tabs and Windows line endings separate words', { todo: 'BUG 1' }, () => {
    assert.equal(summarize('one\ttwo\r\nthree').words, 3);
  });

  test('empty text has 0 words and 0 lines', { todo: 'BUG 1' }, () => {
    assert.deepEqual(summarize(''), { chars: 0, words: 0, lines: 0 });
  });

  // Table-driven: one test body, many cases. Nice for parsers and formatters.
  const cases = [
    ['   ', 0],
    ['word', 1],
    ['a b c d e', 5],
  ];
  for (const [text, expected] of cases) {
    test(`${JSON.stringify(text)} has ${expected} word(s)`, { todo: expected === 0 ? 'BUG 1' : false }, () => {
      assert.equal(summarize(text).words, expected);
    });
  }
});
