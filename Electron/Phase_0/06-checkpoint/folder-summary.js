#!/usr/bin/env node
// =============================================================
// ✅ PHASE 0 CHECKPOINT
// "Write a Node script that reads a folder and writes a JSON
//  summary to a file."
//
// Usage:
//   node 06-checkpoint/folder-summary.js [folder] [output.json]
//   npm run checkpoint                    (summarises Phase_0 itself)
//   npm run checkpoint -- C:\some\folder  (summarise any folder)
//
// Uses: path, fs/promises, process.argv, os, async/await, recursion,
//       error handling. Everything from Phase 0 in one script.
// =============================================================
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');

const IGNORE = new Set(['node_modules', '.git', 'dist-node', 'dist-browser']);

async function scan(dir, depth = 0, maxDepth = 5) {
  const result = { files: 0, folders: 0, totalBytes: 0, byExtension: {}, largest: [] };
  if (depth > maxDepth) return result;

  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch (err) {
    console.warn(`  ⚠ skipped ${dir} (${err.code})`);
    return result;
  }

  for (const entry of entries) {
    if (IGNORE.has(entry.name)) continue;
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      result.folders++;
      const sub = await scan(full, depth + 1, maxDepth);
      result.files += sub.files;
      result.folders += sub.folders;
      result.totalBytes += sub.totalBytes;
      for (const [ext, info] of Object.entries(sub.byExtension)) {
        const cur = (result.byExtension[ext] ??= { count: 0, bytes: 0 });
        cur.count += info.count;
        cur.bytes += info.bytes;
      }
      result.largest.push(...sub.largest);
    } else if (entry.isFile()) {
      const { size } = await fsp.stat(full);
      const ext = path.extname(entry.name).toLowerCase() || '(none)';
      result.files++;
      result.totalBytes += size;
      const cur = (result.byExtension[ext] ??= { count: 0, bytes: 0 });
      cur.count++;
      cur.bytes += size;
      result.largest.push({ path: full, bytes: size });
    }
  }

  result.largest = result.largest.sort((a, b) => b.bytes - a.bytes).slice(0, 5);
  return result;
}

function formatBytes(bytes) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
  return `${bytes.toFixed(i ? 1 : 0)} ${units[i]}`;
}

async function main() {
  const target = path.resolve(process.argv[2] || path.join(__dirname, '..'));
  const output = path.resolve(process.argv[3] || path.join(__dirname, 'summary.json'));

  try {
    const stat = await fsp.stat(target);
    if (!stat.isDirectory()) throw new Error(`${target} is not a folder`);
  } catch (err) {
    console.error('❌', err.code === 'ENOENT' ? `Folder not found: ${target}` : err.message);
    process.exitCode = 1;
    return;
  }

  console.log(`Scanning ${target} ...`);
  const started = Date.now();
  const data = await scan(target);

  const summary = {
    folder: target,
    generatedAt: new Date().toISOString(),
    machine: { platform: os.platform(), user: os.userInfo().username },
    durationMs: Date.now() - started,
    totals: {
      files: data.files,
      folders: data.folders,
      size: formatBytes(data.totalBytes),
      bytes: data.totalBytes,
    },
    byExtension: Object.fromEntries(
      Object.entries(data.byExtension).sort((a, b) => b[1].count - a[1].count)
    ),
    largestFiles: data.largest.map((f) => ({
      path: path.relative(target, f.path),
      size: formatBytes(f.bytes),
    })),
  };

  await fsp.writeFile(output, JSON.stringify(summary, null, 2), 'utf-8');
  console.log(`✅ ${summary.totals.files} files, ${summary.totals.folders} folders, ${summary.totals.size}`);
  console.log(`📄 Summary written to ${output}`);
}

main();
