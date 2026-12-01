// =============================================================
// PHASE 5 · a component test for the editor page (lesson 03)
//
// Renders the real EditorPage with the real DocumentService, and a fake
// ElectronService underneath. Then it does what a user does: type, look
// at the buttons, click Save. Still no Electron: jsdom plays the browser.
// =============================================================
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorPage } from './editor';
import { ElectronService } from '../core/electron.service';
import { LoggerService } from '../core/logger.service';
import { createFakeElectron, type FakeElectron } from '../../testing/fake-electron.service';

describe('EditorPage', () => {
  let fixture: ComponentFixture<EditorPage>;
  let electron: FakeElectron;
  const $ = <T extends Element>(selector: string) => fixture.nativeElement.querySelector(selector) as T;
  const button = (text: string) =>
    [...fixture.nativeElement.querySelectorAll('button')].find((b: HTMLButtonElement) => b.textContent?.trim() === text) as HTMLButtonElement;

  async function render(fake = createFakeElectron()) {
    electron = fake;
    TestBed.configureTestingModule({
      imports: [EditorPage],
      providers: [
        provideRouter([]),
        { provide: ElectronService, useValue: electron },
        { provide: LoggerService, useValue: { info: vi.fn(), error: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(EditorPage);
    // This app uses Zone.js, and in a Zone.js TestBed nothing runs change
    // detection for you: without this line the @if blocks never render.
    // (A zoneless app gets automatic change detection in tests by default.)
    fixture.autoDetectChanges();
    await fixture.whenStable();
  }

  /** Type like a user: set the value, fire 'input'. */
  async function type(text: string) {
    const area = $<HTMLTextAreaElement>('textarea');
    area.value = text;
    area.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(() => render());

  it('Save is disabled until something changes', async () => {
    expect(button('Save').disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('✔ saved');

    await type('hello');

    expect(button('Save').disabled).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('● unsaved changes');
  });

  it('clicking Save sends exactly what is in the textarea', async () => {
    await type('hello');
    button('Save').click();
    await fixture.whenStable();

    expect(electron.saveFile).toHaveBeenCalledWith('hello');
    expect(button('Save').disabled).toBe(true);
    expect($('.doc-name').textContent).toBe('notes.txt');
  });

  it('shows the Electron help text in Electron…', () => {
    expect(fixture.nativeElement.textContent).toContain('right-click the tray icon');
  });

  it('…and the browser help text in a browser', async () => {
    TestBed.resetTestingModule();
    await render(createFakeElectron({ isElectron: false }));
    expect(fixture.nativeElement.textContent).toContain('Browser mode');
  });
});
