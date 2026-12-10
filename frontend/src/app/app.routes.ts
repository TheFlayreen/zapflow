import type { Routes } from '@angular/router';
import { Shell } from './layout/shell';

export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [
      { path: '', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
      // { path: 'zaps', loadChildren: () => import('./features/zaps/zaps.routes') },
    ],
  },
  { path: '**', redirectTo: '' },
];
