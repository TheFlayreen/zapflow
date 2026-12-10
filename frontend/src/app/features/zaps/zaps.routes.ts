import type { Routes } from '@angular/router';

export default [
  { path: '', loadComponent: () => import('./zap-list').then((m) => m.ZapList) },
  { path: 'new', loadComponent: () => import('./zap-editor').then((m) => m.ZapEditor) },
  { path: ':id', loadComponent: () => import('./zap-editor').then((m) => m.ZapEditor) },
] satisfies Routes;
