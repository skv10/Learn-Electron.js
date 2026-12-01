// =============================================================
// PHASE 5 · testing code that DOES import 'electron' (lesson 03)
//
// menu.ts calls Menu.buildFromTemplate() and Menu.setApplicationMenu().
// Outside Electron, `require('electron')` just gives you the PATH to
// electron.exe, not the API. So we replace the module with vi.mock():
// the fake captures the template, and the test inspects it like data.
//
// Use this sparingly. Moving logic out (main-logic.ts) is usually better
// than mocking Electron, but for "is my menu wired up right?" it's handy.
// =============================================================
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MenuItemConstructorOptions } from 'electron';

// vi.hoisted: these exist before the (hoisted) vi.mock factory runs.
const electron = vi.hoisted(() => {
  const saveItem = { enabled: false };
  return {
    saveItem,
    buildFromTemplate: vi.fn((template: unknown) => ({ template })),
    setApplicationMenu: vi.fn(),
    getApplicationMenu: vi.fn(() => ({ getMenuItemById: (id: string) => (id === 'save' ? saveItem : null) })),
    quit: vi.fn(),
  };
});

vi.mock('electron', () => ({
  app: { getName: () => 'Angular Desk', getVersion: () => '1.0.0', isPackaged: false, quit: electron.quit },
  dialog: { showMessageBox: vi.fn() },
  shell: { openExternal: vi.fn() },
  Menu: {
    buildFromTemplate: electron.buildFromTemplate,
    setApplicationMenu: electron.setApplicationMenu,
    getApplicationMenu: electron.getApplicationMenu,
  },
}));
// menu.ts imports diagnostics.ts (for the log path in About), which imports
// electron-log. Not needed here, so replace it too.
vi.mock('./diagnostics', () => ({ logFilePath: () => 'C:\\logs\\main.log' }));

import { buildAppMenu, setSaveEnabled } from './menu';

type Item = MenuItemConstructorOptions;

function build() {
  const deps = { getWindow: () => null, send: vi.fn(), closeToTray: true, onCloseToTrayChange: vi.fn() };
  buildAppMenu(deps);
  const template = electron.buildFromTemplate.mock.calls.at(-1)![0] as Item[];
  const menu = (label: string) => template.find((m) => m.label?.replace('&', '') === label)!.submenu as Item[];
  const item = (menuLabel: string, label: string) => menu(menuLabel).find((i) => i.label === label)!;
  /** Simulate a click: Electron calls click(menuItem, window, event). */
  const click = (menuLabel: string, label: string, menuItem: object = {}) =>
    (item(menuLabel, label).click as (...args: unknown[]) => void)(menuItem, undefined, {});
  return { deps, template, item, click };
}

describe('the application menu', () => {
  beforeEach(() => vi.clearAllMocks());

  it('is installed as THE application menu', () => {
    build();
    expect(electron.setApplicationMenu).toHaveBeenCalledOnce();
  });

  it('has File, Edit, Go, View and Help', () => {
    const { template } = build();
    expect(template.map((m) => m.label ?? m.role)).toEqual(['&File', '&Edit', '&Go', '&View', 'help']);
  });

  it('File → Save starts disabled, with the usual shortcut', () => {
    const { item } = build();
    expect(item('File', 'Save')).toMatchObject({ id: 'save', enabled: false, accelerator: 'CmdOrCtrl+S' });
  });

  it.each([
    ['New', { type: 'new' }],
    ['Open…', { type: 'open' }],
    ['Save', { type: 'save' }],
    ['Save As…', { type: 'save-as' }],
  ])('File → %s sends %o to Angular', (label, command) => {
    const { deps, click } = build();
    click('File', label);
    expect(deps.send).toHaveBeenCalledWith(command);
  });

  it('Go → Checkpoint: Editor navigates to /editor', () => {
    const { deps, click } = build();
    click('Go', 'Checkpoint: Editor');
    expect(deps.send).toHaveBeenCalledWith({ type: 'navigate', url: '/editor' });
  });

  it('File → Quit goes through app.quit() (so the unsaved-changes check runs)', () => {
    const { click, item } = build();
    expect(item('File', 'Quit').role).toBeUndefined(); // a role would quit without asking
    click('File', 'Quit');
    expect(electron.quit).toHaveBeenCalledOnce();
  });

  it('the Close to Tray checkbox reports its new value', () => {
    const { deps, click } = build();
    click('File', 'Close to Tray', { checked: false });
    expect(deps.onCloseToTrayChange).toHaveBeenCalledWith(false);
  });

  it('setSaveEnabled() flips the real Save item', () => {
    setSaveEnabled(true);
    expect(electron.saveItem.enabled).toBe(true);
    setSaveEnabled(false);
    expect(electron.saveItem.enabled).toBe(false);
  });
});
