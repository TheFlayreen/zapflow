import { Component, computed, inject, input } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

const ERRORS: Record<string, string> = {
  denied: 'You cancelled the GitHub sign-in.',
  failed: 'Sign-in with GitHub failed. Please try again.',
  github_down: 'GitHub is having trouble right now. Please try again in a minute.',
};

@Component({
  selector: 'app-login',
  template: `
    <section class="card">
      <h1>Automate your dev workflow</h1>
      <p class="muted">Connect a trigger to an action. Start with GitHub: comment on every new pull request.</p>
      @if (errorMessage(); as message) {
        <p class="error" role="alert">{{ message }}</p>
      }
      <button type="button" class="btn-github" (click)="auth.signIn()">
        <svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true">
          <path
            fill="currentColor"
            d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
          />
        </svg>
        Sign in with GitHub
      </button>
      <p class="hint">We ask for access to your repositories so Zaps can add webhooks and post comments.</p>
    </section>
  `,
  styles: `
    .card {
      max-width: 440px;
      margin: 64px auto;
      padding: 32px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      text-align: center;
    }
    h1 { margin-top: 0; font-size: 24px; }
    .muted { color: var(--text-muted); }
    .hint { color: var(--text-muted); font-size: 13px; margin-bottom: 0; }
    .error { color: var(--danger); }
    .btn-github {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin: 16px 0;
      padding: 10px 20px;
      font: inherit;
      font-weight: 600;
      color: #fff;
      background: #24292f;
      border: none;
      border-radius: var(--radius);
      cursor: pointer;
    }
    .btn-github:hover { background: #32383f; }
  `,
})
export class Login {
  protected readonly auth = inject(AuthService);
  /** Bound from the ?error= query param (withComponentInputBinding). */
  readonly error = input<string>();
  protected readonly errorMessage = computed(() => {
    const code = this.error();
    return code ? (ERRORS[code] ?? ERRORS['failed']) : null;
  });
}
