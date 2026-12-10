import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-home',
  template: `
    <h1>Hi, {{ auth.user()?.name || auth.user()?.login }} 👋</h1>
    <p class="muted">Your Zaps will show up here.</p>
  `,
  styles: `
    .muted { color: var(--text-muted); }
  `,
})
export class Home {
  protected readonly auth = inject(AuthService);
}
