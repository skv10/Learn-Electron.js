import { Routes } from '@angular/router';
import { HomePage } from './pages/home';
import { FilesPage } from './pages/files';
import { ZonePage } from './pages/zone';
import { RoutingPage, RoutingDetailPage } from './pages/routing';
import { OriginPage } from './pages/origin';
import { EditorPage } from './pages/editor';

export const routes: Routes = [
  { path: '', component: HomePage, title: 'Where am I?' },
  { path: 'files', component: FilesPage, title: 'Files' },
  { path: 'zone', component: ZonePage, title: 'Zone.js & IPC' },
  {
    path: 'routing',
    component: RoutingPage,
    title: 'Routing',
    children: [{ path: 'detail/:id', component: RoutingDetailPage }],
  },
  { path: 'origin', component: OriginPage, title: 'file:// vs http://' },
  { path: 'editor', component: EditorPage, title: 'Editor' }, // PHASE 3 checkpoint
  { path: '**', redirectTo: '' },
];
