import type { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';
import { Shell } from './layout/shell';

export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [
      {
        path: 'login',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/login/login').then((m) => m.Login),
      },
      { path: 'zaps', canActivate: [authGuard], loadChildren: () => import('./features/zaps/zaps.routes') },
      { path: '', pathMatch: 'full', redirectTo: 'zaps' },
    ],
  },
  { path: '**', redirectTo: '' },
];
