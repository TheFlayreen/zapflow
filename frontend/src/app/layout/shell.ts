import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink],
  template: `
    <header class="topbar">
      <a routerLink="/" class="brand">⚡ ZapFlow</a>
      @if (auth.user(); as user) {
        <div class="user">
          @if (user.avatarUrl) {
            <img [src]="user.avatarUrl" alt="" width="28" height="28" />
          }
          <span>{{ user.login }}</span>
          <button type="button" class="link" (click)="auth.signOut()">Sign out</button>
        </div>
      }
    </header>
    <main class="content">
      <router-outlet />
    </main>
  `,
  styles: `
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 56px;
      padding: 0 24px;
      border-bottom: 1px solid var(--border);
      background: var(--surface);
    }
    .brand {
      font-weight: 700;
      font-size: 18px;
      color: var(--text);
      text-decoration: none;
    }
    .user {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 14px;
    }
    .user img { border-radius: 50%; }
    .link {
      font: inherit;
      color: var(--text-muted);
      background: none;
      border: none;
      cursor: pointer;
      padding: 0;
    }
    .link:hover { color: var(--text); text-decoration: underline; }
    .content {
      max-width: 960px;
      margin: 0 auto;
      padding: 32px 24px;
    }
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
}
