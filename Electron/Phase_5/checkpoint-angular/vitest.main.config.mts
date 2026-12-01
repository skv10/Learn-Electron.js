// =============================================================
// PHASE 5 · Vitest for the MAIN-process code (electron/*.test.ts)
//
//   npm run test:main
//
// Separate from `ng test` on purpose: main runs in Node, not in a browser,
// so no jsdom and no Angular TestBed. Vitest runs the TypeScript directly.
// (ng test ignores this file: it builds its own Vitest config.)
// =============================================================
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['electron/**/*.test.ts'],
    environment: 'node',
  },
});
