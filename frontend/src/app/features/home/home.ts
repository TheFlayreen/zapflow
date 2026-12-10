import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { HealthService } from '../../core/api/health.service';

@Component({
  selector: 'app-home',
  template: `
    <h1>Welcome to ZapFlow</h1>
    <p class="muted">When something happens in one tool, do something in another.</p>
    <p>
      API:
      @if (health(); as h) {
        <strong>{{ h.status }}</strong> · DB: <strong>{{ h.db }}</strong>
      } @else {
        <strong class="error">unreachable</strong>
      }
    </p>
  `,
  styles: `
    .muted { color: var(--text-muted); }
    .error { color: var(--danger); }
  `,
})
export class Home {
  private readonly healthService = inject(HealthService);
  protected readonly health = toSignal(this.healthService.check().pipe(catchError(() => of(null))));
}
