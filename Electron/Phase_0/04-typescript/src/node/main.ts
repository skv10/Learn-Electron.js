// "Main process" side: implements the shared contract using Node APIs.
import * as fs from 'fs/promises';
import * as path from 'path';
import { DesktopApi, FileInfo } from '../shared/api';

const api: DesktopApi = {
  async listFiles(folder: string): Promise<FileInfo[]> {
    const entries = await fs.readdir(folder, { withFileTypes: true });
    return Promise.all(
      entries.map(async (e) => ({
        name: e.name,
        isDirectory: e.isDirectory(),
        sizeBytes: e.isDirectory() ? 0 : (await fs.stat(path.join(folder, e.name))).size,
      }))
    );
  },
  getPlatform: () => process.platform,
};

async function run(): Promise<void> {
  console.log('[TS node] platform:', api.getPlatform());
  const files = await api.listFiles(path.join(__dirname, '..', '..', 'src'));
  console.log('[TS node] src contains:', files.map((f) => f.name));

  // 🧪 TRY IT: uncomment the next line and run `npm run build:node`.
  // You'll get an error because DOM types are not available in Node.
  // document.title = 'nope';
}

run();
