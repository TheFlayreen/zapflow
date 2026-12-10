import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import { type ZapRun, ZapsService } from '../../core/api/zaps.service';

/** Recent runs of one Zap: what triggered it and what happened. */
@Component({
  selector: 'app-zap-runs',
  imports: [DatePipe],
  template: `
    <section class="card">
      <header class="head">
        <h2>Recent runs</h2>
        <button type="button" class="btn" [disabled]="loading()" (click)="load()">{{ loading() ? 'Refreshing…' : 'Refresh' }}</button>
      </header>
      @if (error(); as msg) {
        <p class="error-text">{{ msg }}</p>
      } @else if (runs().length === 0) {
        <p class="muted">No runs yet. Turn the Zap on and open a pull request on the repository.</p>
      } @else {
        <ul class="runs">
          @for (run of runs(); track run.id) {
            <li>
              <span class="status" [class]="run.status">{{ label[run.status] }}</span>
              <div class="what">
                @if (run.trigger.url) {
                  <a [href]="run.trigger.url" target="_blank" rel="noopener">#{{ run.trigger.number }} {{ run.trigger.title }}</a>
                } @else {
                  <span>{{ run.trigger.title }}</span>
                }
                @if (run.error) { <span class="error-text">{{ run.error }}</span> }
              </div>
              @if (run.resultUrl) {
                <a class="result" [href]="run.resultUrl" target="_blank" rel="noopener">View comment ↗</a>
              }
              <time class="muted" [attr.datetime]="run.createdAt">{{ run.createdAt | date: 'MMM d, HH:mm:ss' }}</time>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .runs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
    li { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--border); font-size: 14px; }
    .what { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .what a { color: inherit; }
    .result { white-space: nowrap; color: var(--primary); }
    time { font-size: 12px; white-space: nowrap; }
    .status { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; text-transform: uppercase; }
    .success { background: color-mix(in srgb, var(--success) 12%, transparent); color: var(--success); }
    .error { background: color-mix(in srgb, var(--danger) 12%, transparent); color: var(--danger); }
    .running { background: var(--bg); color: var(--text-muted); }
  `,
})
export class ZapRuns {
  readonly zapId = input.required<string>();
  private readonly zaps = inject(ZapsService);

  protected readonly runs = signal<ZapRun[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly label = { success: 'Success', error: 'Failed', running: 'Running' } as const;

  constructor() {
    effect(() => void this.load(this.zapId()));
  }

  async load(id = this.zapId()) {
    this.loading.set(true);
    try {
      this.runs.set(await firstValueFrom(this.zaps.runs(id)));
      this.error.set(null);
    } catch (err) {
      this.error.set(toApiError(err).message);
    } finally {
      this.loading.set(false);
    }
  }
}
