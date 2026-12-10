import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import { type AppDef, AppsService } from '../../core/api/apps.service';
import { type Zap, ZapsService } from '../../core/api/zaps.service';
import { AppIcon } from '../../shared/app-icon';
import { CopilotPanel } from './copilot-panel';

@Component({
  selector: 'app-zap-list',
  imports: [RouterLink, AppIcon, CopilotPanel],
  template: `
    <div class="header">
      <div>
        <h1>My Zaps</h1>
        <p class="muted">When something happens in one app, do something in another.</p>
      </div>
      <a routerLink="/zaps/new" class="btn btn-primary">+ Create Zap</a>
    </div>

    <app-copilot-panel />

    @if (error(); as message) {
      <p class="error-text" role="alert">{{ message }}</p>
    }

    @if (zaps() === null) {
      <p class="muted">Loading…</p>
    } @else if (zaps()!.length === 0) {
      <div class="card empty">
        <h2>No Zaps yet</h2>
        <p class="muted">Start with: when a pull request is opened on GitHub, comment on it.</p>
        <a routerLink="/zaps/new" class="btn btn-primary">Create your first Zap</a>
      </div>
    } @else {
      <ul class="list">
        @for (zap of zaps(); track zap.id) {
          <li class="card row">
            <div class="apps">
              @if (app(zap.trigger.app); as a) {
                <app-icon [name]="a.name" [color]="a.color" />
              }
              <span class="arrow">→</span>
              @if (app(zap.action.app); as a) {
                <app-icon [name]="a.name" [color]="a.color" />
              }
            </div>
            <a class="info" [routerLink]="['/zaps', zap.id]">
              <strong>{{ zap.name }}</strong>
              <span class="muted summary">{{ summary(zap) }}</span>
            </a>
            <span class="badge" [class.badge-on]="zap.enabled">{{ zap.enabled ? 'On' : 'Off' }}</span>
            <label class="switch">
              <input
                type="checkbox"
                [attr.aria-label]="'Turn ' + zap.name + (zap.enabled ? ' off' : ' on')"
                [checked]="zap.enabled"
                [disabled]="busy() === zap.id"
                (change)="toggle(zap, $any($event.target))"
              />
              <span></span>
            </label>
            <button type="button" class="btn btn-danger" [disabled]="busy() === zap.id" (click)="remove(zap)">Delete</button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 24px; }
    .empty { text-align: center; padding: 40px; }
    .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
    .row { display: flex; align-items: center; gap: 16px; padding: 14px 16px; }
    .apps { display: flex; align-items: center; gap: 6px; }
    .arrow { color: var(--text-muted); }
    .info { flex: 1; display: flex; flex-direction: column; gap: 2px; color: inherit; text-decoration: none; min-width: 0; }
    .info:hover strong { text-decoration: underline; }
    .summary { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class ZapList {
  private readonly zapsService = inject(ZapsService);
  private readonly apps = toSignal(inject(AppsService).apps$, { initialValue: [] as AppDef[] });

  protected readonly zaps = signal<Zap[] | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  private readonly appsById = computed(() => new Map(this.apps().map((a) => [a.id, a])));

  constructor() {
    void this.load();
  }

  protected app(id: string): AppDef | undefined {
    return this.appsById().get(id);
  }

  protected summary(zap: Zap): string {
    const trigger = this.app(zap.trigger.app)?.triggers.find((t) => t.id === zap.trigger.event)?.name ?? zap.trigger.event;
    const action = this.app(zap.action.app)?.actions.find((a) => a.id === zap.action.type)?.name ?? zap.action.type;
    const repo = zap.trigger.config['repo'];
    return `${trigger}${repo ? ` in ${repo}` : ''} → ${action}`;
  }

  private async load() {
    try {
      this.zaps.set(await firstValueFrom(this.zapsService.list()));
    } catch (err) {
      this.error.set(toApiError(err).message);
      this.zaps.set([]);
    }
  }

  protected async toggle(zap: Zap, input: HTMLInputElement) {
    this.busy.set(zap.id);
    this.error.set(null);
    try {
      const updated = await firstValueFrom(this.zapsService.setEnabled(zap.id, !zap.enabled));
      this.zaps.update((list) => list?.map((z) => (z.id === zap.id ? updated : z)) ?? null);
    } catch (err) {
      const e = toApiError(err);
      this.error.set(e.issues[0]?.message ?? e.message);
      // The [checked] binding didn't change, so Angular won't touch the DOM: snap the switch back ourselves.
      input.checked = zap.enabled;
    } finally {
      this.busy.set(null);
    }
  }

  protected async remove(zap: Zap) {
    if (!confirm(`Delete "${zap.name}"? This can't be undone.`)) return;
    this.busy.set(zap.id);
    try {
      await firstValueFrom(this.zapsService.delete(zap.id));
      this.zaps.update((list) => list?.filter((z) => z.id !== zap.id) ?? null);
    } catch (err) {
      this.error.set(toApiError(err).message);
    } finally {
      this.busy.set(null);
    }
  }
}
