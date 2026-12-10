import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import { CopilotService } from '../../core/api/copilot.service';

const EXAMPLES = [
  'When a pull request is opened, comment thanks',
  'Welcome new PRs with a link to the contributing guide and the target branch',
];

/** Describe a Zap in words; the draft opens in the editor for review. */
@Component({
  selector: 'app-copilot-panel',
  imports: [FormsModule],
  template: `
    <section class="card copilot">
      <h2>✨ Describe a Zap</h2>
      <p class="muted">Copilot drafts it; you review it in the editor and turn it on.</p>
      <form (ngSubmit)="submit()">
        <textarea
          name="prompt"
          [(ngModel)]="prompt"
          rows="2"
          maxlength="1000"
          placeholder="e.g. When a pull request is opened in my repo, comment thanks"
          aria-label="Describe the Zap you want"
          [disabled]="busy()"
        ></textarea>
        <div class="row">
          <div class="examples">
            @for (example of examples; track example) {
              <button type="button" class="chip" [disabled]="busy()" (click)="prompt = example">{{ example }}</button>
            }
          </div>
          <button type="submit" class="btn btn-primary" [disabled]="busy() || prompt.trim().length < 3">
            {{ busy() ? 'Drafting…' : 'Draft Zap' }}
          </button>
        </div>
        @if (error(); as msg) {
          <p class="error-text" role="alert">{{ msg }}</p>
        }
      </form>
    </section>
  `,
  styles: `
    .copilot { margin-bottom: 24px; border-color: color-mix(in srgb, var(--primary) 35%, var(--border)); }
    h2 { margin-bottom: 4px; }
    p { margin-top: 0; }
    textarea { width: 100%; min-height: 64px; }
    .row { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-top: 10px; }
    .examples { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip {
      font: inherit; font-size: 12px; padding: 3px 10px; text-align: left;
      border: 1px dashed var(--border); border-radius: 999px; background: var(--bg); color: var(--text); cursor: pointer;
      &:hover:not(:disabled) { border-color: var(--primary); color: var(--primary); }
    }
    .btn { flex-shrink: 0; }
  `,
})
export class CopilotPanel {
  private readonly copilot = inject(CopilotService);
  private readonly router = inject(Router);

  protected prompt = '';
  protected readonly examples = EXAMPLES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit() {
    this.busy.set(true);
    this.error.set(null);
    try {
      const result = await firstValueFrom(this.copilot.draft(this.prompt.trim()));
      // The editor picks the draft up from navigation state; nothing has been saved yet.
      await this.router.navigateByUrl('/zaps/new', { state: { copilot: result } });
    } catch (err) {
      const e = toApiError(err);
      this.error.set(e.issues[0]?.message ?? e.message);
    } finally {
      this.busy.set(false);
    }
  }
}
