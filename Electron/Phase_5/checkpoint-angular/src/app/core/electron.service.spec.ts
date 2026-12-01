// =============================================================
// PHASE 5 · unit tests for ElectronService itself (lesson 03)
//
// Other specs fake ElectronService. To test the service ITSELF, we fake
// one level lower: window.electronAPI, the object preload.ts exposes.
// Do this in one spec only. Everywhere else, faking the service is simpler.
//
// The interesting test is gotcha #3 from Phase 2: callbacks from IPC
// arrive OUTSIDE Angular's zone, and the service must bring them back in.
// =============================================================
import { NgZone, provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ElectronAPI, MenuCommand } from '../../../electron/electron-api';
import { ElectronService } from './electron.service';

/** A fake preload API. Only the methods the tests use. */
function fakeApi() {
  let menuListener: ((c: MenuCommand) => void) | null = null;
  const unsubscribe = vi.fn(() => (menuListener = null));
  const api = {
    getAppInfo: vi.fn(async () => ({ mode: 'file' }) as never),
    onMenuCommand: vi.fn((cb: (c: MenuCommand) => void) => {
      menuListener = cb;
      return unsubscribe;
    }),
  };
  /** Simulate main sending 'menu:command' (arrives outside Angular's zone, like real IPC). */
  const push = (command: MenuCommand) => TestBed.inject(NgZone).runOutsideAngular(() => menuListener?.(command));
  return { api: api as unknown as ElectronAPI, raw: api, push, unsubscribe };
}

function createService() {
  TestBed.configureTestingModule({ providers: [provideZoneChangeDetection()] });
  return TestBed.inject(ElectronService);
}

describe('ElectronService', () => {
  afterEach(() => {
    delete window.electronAPI;
  });

  describe('in a browser (no preload)', () => {
    it('says it is not Electron, and falls back', async () => {
      const service = createService();
      expect(service.isElectron).toBe(false);
      await expect(service.getAppInfo()).resolves.toBeNull();
      await expect(service.openFile()).rejects.toThrow('needs Electron');
      expect(() => service.setDocumentState({ dirty: true, name: null })).not.toThrow();
    });
  });

  describe('in Electron (fake window.electronAPI)', () => {
    it('forwards calls to the preload API', async () => {
      const { api, raw } = fakeApi();
      window.electronAPI = api; // BEFORE the service is created: it reads window once
      const service = createService();
      expect(service.isElectron).toBe(true);
      await service.getAppInfo();
      expect(raw.getAppInfo).toHaveBeenCalledOnce();
    });

    it('menuCommand$ delivers IPC pushes INSIDE the Angular zone (gotcha #3)', () => {
      const { api, push } = fakeApi();
      window.electronAPI = api;
      const service = createService();

      const seen: { command: MenuCommand; inZone: boolean }[] = [];
      const sub = service.menuCommand$.subscribe((command) => seen.push({ command, inZone: NgZone.isInAngularZone() }));
      push({ type: 'save' });

      // Without the zone.run() in ElectronService, inZone would be false and
      // the screen wouldn't update after a menu click.
      expect(seen).toEqual([{ command: { type: 'save' }, inZone: true }]);
      sub.unsubscribe();
    });

    it('unsubscribing removes the IPC listener (no leaks)', () => {
      const { api, unsubscribe } = fakeApi();
      window.electronAPI = api;
      const service = createService();

      const sub = service.menuCommand$.subscribe();
      expect(unsubscribe).not.toHaveBeenCalled();
      sub.unsubscribe();
      expect(unsubscribe).toHaveBeenCalledOnce();
    });
  });
});
