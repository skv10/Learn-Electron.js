// =============================================================
// PHASE 5 · unit tests for DocumentService (lesson 03)
//
//   npm test          (ng test --watch=false: Vitest + jsdom, no Electron)
//
// DocumentService is the app's real logic: unsaved changes, save / save
// as / open, menu commands. Everything Electron-ish goes through
// ElectronService, so the test swaps that one service for a fake.
// =============================================================
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentService } from './document.service';
import { ElectronService } from './electron.service';
import { LoggerService } from './logger.service';
import { OPENED, SAVED, createFakeElectron, type FakeElectron } from '../../testing/fake-electron.service';

@Component({ template: '' })
class Blank {}

describe('DocumentService', () => {
  let electron: FakeElectron;
  let logger: { error: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };
  let doc: DocumentService;

  function setup(fake = createFakeElectron()) {
    electron = fake;
    logger = { error: vi.fn(), info: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Blank },
          { path: 'editor', component: Blank },
          { path: 'files', component: Blank },
        ]),
        { provide: ElectronService, useValue: electron },
        { provide: LoggerService, useValue: logger },
      ],
    });
    doc = TestBed.inject(DocumentService);
  }

  beforeEach(() => setup());

  it('starts as a clean, untitled document and tells main so', () => {
    TestBed.tick(); // run pending effects (the one that calls setDocumentState)
    expect(doc.dirty()).toBe(false);
    expect(doc.name()).toBeNull();
    expect(electron.setDocumentState).toHaveBeenLastCalledWith({ dirty: false, name: null });
  });

  it('typing makes it dirty, and main hears about it (menu, tray, title)', () => {
    doc.content.set('hi');
    TestBed.tick();
    expect(doc.dirty()).toBe(true);
    expect(electron.setDocumentState).toHaveBeenLastCalledWith({ dirty: true, name: null });
  });

  it('save() sends the content to main and becomes clean', async () => {
    doc.content.set('hi');
    await doc.save();
    expect(electron.saveFile).toHaveBeenCalledWith('hi');
    expect(electron.saveFileAs).not.toHaveBeenCalled();
    expect(doc.dirty()).toBe(false);
    expect(doc.name()).toBe(SAVED.name);
    expect(doc.status()).toContain('Saved 2 bytes');
  });

  it('save({ as: true }) always asks where (saveFileAs)', async () => {
    await doc.save({ as: true });
    expect(electron.saveFileAs).toHaveBeenCalledOnce();
    expect(electron.saveFile).not.toHaveBeenCalled();
  });

  it('a cancelled Save dialog keeps the changes', async () => {
    electron.saveFile.mockResolvedValueOnce(null); // null = user pressed Cancel
    doc.content.set('keep me');
    await doc.save();
    expect(doc.dirty()).toBe(true);
    expect(doc.status()).toBe('Save cancelled');
  });

  it('a failed save is shown AND logged, and the changes are kept', async () => {
    electron.saveFile.mockRejectedValueOnce(new Error('EACCES: permission denied'));
    doc.content.set('important');
    await doc.save();
    expect(doc.dirty()).toBe(true);
    expect(doc.status()).toContain('EACCES');
    expect(logger.error).toHaveBeenCalledWith('save failed', expect.any(Error));
  });

  it('open() loads the file and is clean afterwards', async () => {
    await doc.open();
    expect(doc.content()).toBe(OPENED.content);
    expect(doc.name()).toBe('todo.md');
    expect(doc.dirty()).toBe(false);
    expect(logger.info).toHaveBeenCalledWith('opened todo.md (11 bytes)');
  });

  it('New with unsaved changes asks first, and Cancel keeps the text', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    doc.content.set('draft');
    doc.newDocument();
    expect(confirm).toHaveBeenCalledOnce();
    expect(doc.content()).toBe('draft');
    expect(electron.forgetFile).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('File → Save in the native menu switches to the editor and saves', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/files');
    doc.content.set('from the menu');

    electron.menu.next({ type: 'save' }); // what main's menu click turns into

    // handle() is async (navigate, then save): wait for its effect.
    await vi.waitFor(() => expect(electron.saveFile).toHaveBeenCalledWith('from the menu'));
    expect(router.url).toBe('/editor');
  });

  it('Go → Files in the native menu navigates', async () => {
    electron.menu.next({ type: 'navigate', url: '/files' });
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/files'));
  });

  // ---------- PHASE 6 ----------
  it('analyze() asks main (utility process) and keeps the stats', async () => {
    doc.content.set('hello world');
    const pending = doc.analyze();
    expect(doc.analyzing()).toBe(true); // the button shows "Analyzing…"
    await pending;
    expect(electron.analyzeDocument).toHaveBeenCalledWith('hello world');
    expect(doc.analyzing()).toBe(false);
    expect(doc.stats()?.words).toBe(2);
  });

  it('a failed analysis is shown and logged, and the button comes back', async () => {
    electron.analyzeDocument.mockRejectedValueOnce(new Error('analyzer exited with code 1'));
    await doc.analyze();
    expect(doc.analyzing()).toBe(false);
    expect(doc.status()).toContain('analyzer exited');
    expect(logger.error).toHaveBeenCalledWith('analyze failed', expect.any(Error));
  });

  describe('in a browser (npm run web)', () => {
    beforeEach(() => {
      TestBed.resetTestingModule();
      setup(createFakeElectron({ isElectron: false }));
    });

    it('save() downloads instead of calling Electron', async () => {
      // jsdom has no blob URLs and can't download: stub just those two bits.
      URL.createObjectURL = vi.fn(() => 'blob:fake');
      URL.revokeObjectURL = vi.fn();
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      doc.content.set('web text');
      await doc.save();

      expect(electron.saveFile).not.toHaveBeenCalled();
      expect(click).toHaveBeenCalledOnce();
      expect(doc.status()).toContain('Downloaded untitled.txt');
      click.mockRestore();
    });
  });
});
