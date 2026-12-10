import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

export interface CurrentUser {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
}

/**
 * Session state. The session itself is an httpOnly cookie set by the API,
 * so the app never sees a token; it only asks /api/auth/me who is signed in.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _user = signal<CurrentUser | null>(null);
  readonly user = this._user.asReadonly();
  readonly isSignedIn = computed(() => this._user() !== null);

  /** Called once at startup (app initializer) and after sign-in. */
  async load(): Promise<void> {
    try {
      this._user.set(await firstValueFrom(this.http.get<CurrentUser>('/api/auth/me')));
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 401) {
        this._user.set(null);
        return;
      }
      // API down or unexpected error: treat as signed out, keep the app usable.
      console.error('Failed to load session', err);
      this._user.set(null);
    }
  }

  /** Full-page navigation: the API redirects to GitHub and back. */
  signIn(): void {
    window.location.assign('/api/auth/github');
  }

  async signOut(): Promise<void> {
    await firstValueFrom(this.http.post<void>('/api/auth/logout', {}));
    this._user.set(null);
    await this.router.navigateByUrl('/login');
  }
}
