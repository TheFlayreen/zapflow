import { Component, type OnInit, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, distinctUntilChanged, firstValueFrom, map, of, startWith, switchMap } from 'rxjs';
import { type ApiIssue, toApiError } from '../../core/api/api-error';
import type { CopilotDraft } from '../../core/api/copilot.service';
import { type AppDef, AppsService, type ConfigField, type SampleField } from '../../core/api/apps.service';
import { type Collaborator, GithubService } from '../../core/api/github.service';
import { type ZapInput, ZapsService } from '../../core/api/zaps.service';
import { AppIcon } from '../../shared/app-icon';
import { ZapRuns } from './zap-runs';

type ConfigGroup = FormRecord<FormControl<string>>;

/** Same placeholder syntax as backend/src/lib/template.ts; used only for the preview. */
const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*)\s*\}\}/g;

@Component({
  selector: 'app-zap-editor',
  imports: [ReactiveFormsModule, RouterLink, AppIcon, ZapRuns],
  templateUrl: './zap-editor.html',
  styleUrl: './zap-editor.scss',
})
export class ZapEditor implements OnInit {
  /** Route param; undefined for /zaps/new. */
  readonly id = input<string>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly zaps = inject(ZapsService);
  private readonly router = inject(Router);
  private readonly github = inject(GithubService);

  private readonly apps$ = inject(AppsService).apps$;
  protected readonly apps = toSignal(this.apps$, { initialValue: [] as AppDef[] });
  protected readonly repos = toSignal(
    this.github
      .repos()
      .pipe(
        map((list) => ({ list, error: null as string | null })),
        catchError((err) => of({ list: [], error: toApiError(err).message })),
        startWith(null),
      ),
    { initialValue: null },
  );

  protected readonly form = this.fb.group({
    name: this.fb.control(''),
    enabled: this.fb.control(false),
    trigger: this.fb.group({
      app: this.fb.control(''),
      event: this.fb.control(''),
      config: new FormRecord<FormControl<string>>({}),
    }),
    action: this.fb.group({
      app: this.fb.control(''),
      type: this.fb.control(''),
      config: new FormRecord<FormControl<string>>({}),
    }),
  });

  protected readonly value = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly issues = signal<ApiIssue[]>([]);
  /** Set when the form was pre-filled by Copilot; shown as a review banner. */
  protected readonly copilotNote = signal<string | null>(null);

  protected readonly triggerApp = computed(() => this.apps().find((a) => a.id === this.value().trigger?.app));
  protected readonly trigger = computed(() => this.triggerApp()?.triggers.find((t) => t.id === this.value().trigger?.event));
  protected readonly actionApp = computed(() => this.apps().find((a) => a.id === this.value().action?.app));
  protected readonly action = computed(() => this.actionApp()?.actions.find((a) => a.id === this.value().action?.type));
  protected readonly sampleFields = computed<SampleField[]>(() => this.trigger()?.sampleFields ?? []);
  /** Collaborators of the trigger's repo, for `users` fields (null while loading or without a repo). */
  protected readonly collaborators = toSignal(
    toObservable(computed(() => this.value().trigger?.config?.['repo'] ?? '')).pipe(
      distinctUntilChanged(),
      switchMap((repo) =>
        /^[^/\s]+\/[^/\s]+$/.test(repo)
          ? this.github.collaborators(repo).pipe(
              map((list) => ({ list, error: null as string | null })),
              catchError((err) => of({ list: [] as Collaborator[], error: toApiError(err).message })),
              startWith(null),
            )
          : of(null),
      ),
    ),
    { initialValue: null },
  );
  protected readonly canEnable = computed(() => (this.triggerApp()?.available ?? false) && (this.actionApp()?.available ?? false));

  async ngOnInit() {
    const id = this.id();
    if (!id) {
      await this.applyCopilotDraft();
      return;
    }
    this.loading.set(true);
    try {
      // The catalog must be loaded to rebuild the config fields of the saved trigger/action.
      const [zap] = await Promise.all([firstValueFrom(this.zaps.get(id)), firstValueFrom(this.apps$)]);
      this.patch(zap);
    } catch (err) {
      this.error.set(toApiError(err).message);
    } finally {
      this.loading.set(false);
    }
  }

  /** A Copilot draft arrives via navigation state (see CopilotPanel). It is never saved or enabled here. */
  private async applyCopilotDraft() {
    const result = (history.state as { copilot?: CopilotDraft } | null)?.copilot;
    if (!result) return;
    await firstValueFrom(this.apps$);
    this.patch({ ...result.draft, enabled: false });
    this.issues.set(result.issues);
    this.copilotNote.set(result.explanation);
  }

  /** Fill the form from an existing Zap (or, later, a Copilot draft). */
  protected patch(zap: ZapInput) {
    this.form.patchValue({ name: zap.name, enabled: zap.enabled });
    this.selectTriggerApp(zap.trigger.app, zap.trigger.event);
    this.selectActionApp(zap.action.app, zap.action.type);
    this.form.controls.trigger.controls.config.patchValue(zap.trigger.config);
    this.form.controls.action.controls.config.patchValue(zap.action.config);
  }

  protected selectTriggerApp(appId: string, eventId?: string) {
    const app = this.apps().find((a) => a.id === appId);
    const event = eventId ?? (app?.triggers.length === 1 ? app.triggers[0]!.id : '');
    this.form.controls.trigger.patchValue({ app: appId, event });
    this.rebuildConfig(this.form.controls.trigger.controls.config, app?.triggers.find((t) => t.id === event)?.configFields);
  }

  protected selectTriggerEvent(eventId: string) {
    this.selectTriggerApp(this.form.controls.trigger.controls.app.value, eventId);
  }

  protected selectActionApp(appId: string, typeId?: string) {
    const app = this.apps().find((a) => a.id === appId);
    const type = typeId ?? (app?.actions.length === 1 ? app.actions[0]!.id : '');
    this.form.controls.action.patchValue({ app: appId, type });
    this.rebuildConfig(this.form.controls.action.controls.config, app?.actions.find((a) => a.id === type)?.configFields);
  }

  protected selectActionType(typeId: string) {
    this.selectActionApp(this.form.controls.action.controls.app.value, typeId);
  }

  /** Keep values of fields that still exist, add controls for new ones, drop the rest. */
  private rebuildConfig(group: ConfigGroup, fields: ConfigField[] = []) {
    const previous = group.getRawValue();
    for (const key of Object.keys(group.controls)) group.removeControl(key, { emitEvent: false });
    for (const field of fields) group.addControl(field.key, this.fb.control(previous[field.key] ?? ''), { emitEvent: false });
    group.updateValueAndValidity();
  }

  protected insertField(textarea: HTMLTextAreaElement, key: string, field: SampleField) {
    const control = this.form.controls.action.controls.config.controls[key];
    if (!control) return;
    const token = `{{${field.path}}}`;
    const { selectionStart: start, selectionEnd: end, value } = textarea;
    control.setValue(value.slice(0, start) + token + value.slice(end));
    queueMicrotask(() => {
      textarea.focus();
      textarea.setSelectionRange(start + token.length, start + token.length);
    });
  }

  protected preview(template: string): string {
    const examples = new Map(this.sampleFields().map((f) => [f.path, f.example]));
    return template.replace(PLACEHOLDER, (_m, path: string) => examples.get(path) ?? '');
  }

  protected configValue(step: 'trigger' | 'action', key: string): string {
    return this.form.controls[step].controls.config.controls[key]?.value ?? '';
  }

  /** The logins in a comma-separated `users` field. */
  protected selectedUsers(key: string): string[] {
    return this.configValue('action', key).split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
  }

  /** Selected logins that aren't offered (e.g. from a Copilot draft): shown so they can be removed. */
  protected unknownUsers(key: string, offered: Collaborator[]): string[] {
    const known = new Set(offered.map((p) => p.login.toLowerCase()));
    return this.configValue('action', key)
      .split(',')
      .map((v) => v.trim())
      .filter((v) => v && !known.has(v.toLowerCase()));
  }

  /** Adds or removes a login in a `users` field. */
  protected toggleUser(key: string, login: string) {
    const control = this.form.controls.action.controls.config.controls[key];
    if (!control) return;
    const items = control.value.split(',').map((v) => v.trim()).filter(Boolean);
    const without = items.filter((i) => i.toLowerCase() !== login.toLowerCase());
    control.setValue((without.length === items.length ? [...items, login] : without).join(', '));
    control.markAsDirty();
  }

  protected issueFor(path: string): string | undefined {
    return this.issues().find((i) => i.path === path)?.message;
  }

  protected async save() {
    this.saving.set(true);
    this.error.set(null);
    this.issues.set([]);
    const input = this.form.getRawValue();
    const id = this.id();
    try {
      await firstValueFrom(id ? this.zaps.update(id, input) : this.zaps.create(input));
      await this.router.navigateByUrl('/zaps');
    } catch (err) {
      const e = toApiError(err);
      this.issues.set(e.issues);
      this.error.set(e.issues.length ? 'Please fix the highlighted fields.' : e.message);
    } finally {
      this.saving.set(false);
    }
  }
}

