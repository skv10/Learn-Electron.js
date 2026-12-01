// =============================================================
// PHASE 5 · LoggerService + LoggingErrorHandler (lessons 03 + 05)
// =============================================================
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoggerService } from './logger.service';
import { LoggingErrorHandler } from './logging-error-handler';

describe('LoggerService', () => {
  afterEach(() => {
    delete window.__electronLog;
    vi.restoreAllMocks();
  });

  it('in Electron: writes through window.__electronLog (→ main.log)', () => {
    const electronLog = { error: vi.fn(), warn: vi.fn(), info: vi.fn(), verbose: vi.fn(), debug: vi.fn(), silly: vi.fn(), log: vi.fn() };
    window.__electronLog = electronLog; // what electron-log's preload would add
    const logger = TestBed.inject(LoggerService);

    logger.info('opened a.txt', { size: 3 });

    expect(logger.toFile).toBe(true);
    expect(electronLog.info).toHaveBeenCalledWith('(angular) opened a.txt', { size: 3 });
  });

  it('sends an Error as its stack (an Error object loses it over IPC)', () => {
    const electronLog = { error: vi.fn() } as never;
    window.__electronLog = electronLog;
    TestBed.inject(LoggerService).error('save failed', new Error('disk full'));

    const [, detail] = (electronLog as { error: ReturnType<typeof vi.fn> }).error.mock.calls[0];
    expect(typeof detail).toBe('string');
    expect(detail).toContain('Error: disk full');
    expect(detail).toContain('logging.spec'); // the stack says where it came from
  });

  it('in a browser: falls back to the console', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const logger = TestBed.inject(LoggerService);
    logger.warn('careful');
    expect(logger.toFile).toBe(false);
    expect(warn).toHaveBeenCalledWith('(angular) careful');
  });
});

describe('LoggingErrorHandler', () => {
  it('logs every uncaught error, then still prints it to the console', () => {
    const logger = { error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [LoggingErrorHandler, { provide: LoggerService, useValue: logger }],
    });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('boom');

    TestBed.inject(LoggingErrorHandler).handleError(error);

    expect(logger.error).toHaveBeenCalledWith('uncaught error', error);
    expect(consoleError).toHaveBeenCalled(); // Angular's default behaviour is kept
    consoleError.mockRestore();
  });

  it('never throws, even if logging fails', () => {
    const logger = {
      error: vi.fn(() => {
        throw new Error('IPC is gone');
      }),
    };
    TestBed.configureTestingModule({
      providers: [LoggingErrorHandler, { provide: LoggerService, useValue: logger }],
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => TestBed.inject(LoggingErrorHandler).handleError(new Error('x'))).not.toThrow();
  });
});
