// =============================================================
// Unit tests for bug-lab/lib/folder-size.js (lesson 03)
//
// Real files in a temporary folder, not a mocked `fs`. For file code
// that's usually simpler AND more honest: you test what really happens on
// disk. Each test builds exactly the folder it needs, then deletes it.
// =============================================================
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { folderSize } from '../../bug-lab/lib/folder-size.js';

describe('folderSize()', () => {
  let dir;

  before(() => {
    // tmp/
    //   a.txt      5 bytes
    //   sub/b.txt  3 bytes
    //   sub/deeper/c.txt  2 bytes
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'folder-size-'));
    fs.writeFileSync(path.join(dir, 'a.txt'), 'hello');
    fs.mkdirSync(path.join(dir, 'sub', 'deeper'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'sub', 'b.txt'), 'abc');
    fs.writeFileSync(path.join(dir, 'sub', 'deeper', 'c.txt'), 'xy');
  });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('an empty folder is 0 bytes, 0 files', async () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'folder-size-empty-'));
    try {
      assert.deepEqual(await folderSize(empty), { bytes: 0, files: 0 });
    } finally {
      fs.rmSync(empty, { recursive: true });
    }
  });

  test('adds up files in sub-folders', { todo: 'BUG 2' }, async () => {
    assert.deepEqual(await folderSize(dir), { bytes: 10, files: 3 });
  });

  test('a missing folder rejects (it must not answer 0)', async () => {
    // assert.rejects is the async version of assert.throws. Always `await` it,
    // or the test finishes before the promise does.
    await assert.rejects(folderSize(path.join(dir, 'nope')), { code: 'ENOENT' });
  });
});
