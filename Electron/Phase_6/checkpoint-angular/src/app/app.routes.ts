// =============================================================
// PHASE 6: lazy-loaded pages (lesson 01)
//
// Before: `import { HomePage } from './pages/home'` for every page, so ALL
// pages were in main.js and had to be downloaded, parsed and compiled
// before the first screen. Now each page is its own chunk, loaded the
// first time you go there. Only the first route's page is on the
// startup path.
//
// Measured with `ng build` (Initial total, raw):
//   eager: 319.28 kB  →  lazy: 304.46 kB initial + 6 page chunks of 2–5 kB
//
// In Electron the files come from disk, not the network, so the gain is
// parse/compile time rather than download time: smaller here than on the
// web, but it grows with every page you add. Measure, don't assume.
// =============================================================
import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/home').then((m) => m.HomePage), title: 'Where am I?' },
  { path: 'files', loadComponent: () => import('./pages/files').then((m) => m.FilesPage), title: 'Files' },
  { path: 'zone', loadComponent: () => import('./pages/zone').then((m) => m.ZonePage), title: 'Zone.js & IPC' },
  {
    path: 'routing',
    loadComponent: () => import('./pages/routing').then((m) => m.RoutingPage),
    title: 'Routing',
    children: [{ path: 'detail/:id', loadComponent: () => import('./pages/routing').then((m) => m.RoutingDetailPage) }],
  },
  { path: 'origin', loadComponent: () => import('./pages/origin').then((m) => m.OriginPage), title: 'file:// vs http://' },
  { path: 'editor', loadComponent: () => import('./pages/editor').then((m) => m.EditorPage), title: 'Editor' }, // PHASE 3 checkpoint
  { path: '**', redirectTo: '' },
];
