// =============================================================
// PHASE 5 · a fake ElectronService for unit tests (lesson 03)
//
//   TestBed.configureTestingModule({
//     providers: [{ provide: ElectronService, useValue: createFakeElectron() }],
//   });
//
// This is the payoff of the Phase 2 rule "only ElectronService touches
// window.electronAPI": ONE object to fake, and no test ever needs Electron,
// a preload, or IPC. Every method is a vi.fn(), so a test can
//   - choose what it returns:  fake.saveFile.mockResolvedValue(null)
//   - check how it was called: expect(fake.saveFile).toHaveBeenCalledWith('hi')
//
// (Lives in src/testing/, which tsconfig.app.json excludes: it never ships.)
// =============================================================
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import type { MenuCommand, OpenedFile, SavedFile } from '../../electron/electron-api';
import type { ElectronService } from '../app/core/electron.service';

export const SAVED: SavedFile = { path: 'C:\\docs\\notes.txt', name: 'notes.txt', size: 2 };
export const OPENED: OpenedFile = { path: 'C:\\docs\\todo.md', name: 'todo.md', size: 11, content: '- buy milk\n' };

export function createFakeElectron({ isElectron = true } = {}) {
  /** Push a "menu click" into the app: fake.menu.next({ type: 'save' }) */
  const menu = new Subject<MenuCommand>();
  const fake = {
    isElectron,
    menu,
    menuCommand$: menu.asObservable(),
    getAppInfo: vi.fn(async () => null),
    openFile: vi.fn(async (): Promise<OpenedFile | null> => OPENED),
    saveFile: vi.fn(async (_content: string): Promise<SavedFile | null> => SAVED),
    saveFileAs: vi.fn(async (_content: string): Promise<SavedFile | null> => SAVED),
    analyzeDocument: vi.fn(async (content: string) => ({
      chars: content.length, words: 2, uniqueWords: 2, lines: 1, sentences: 1, readingMinutes: 1, topWords: [], tookMs: 1,
    })),
    forgetFile: vi.fn(),
    setDocumentState: vi.fn(),
  };
  // `satisfies` = the compiler checks every fake method against the real
  // service. Rename saveFile in ElectronService and this file stops compiling.
  return fake satisfies Partial<Record<keyof ElectronService, unknown>>;
}

export type FakeElectron = ReturnType<typeof createFakeElectron>;
