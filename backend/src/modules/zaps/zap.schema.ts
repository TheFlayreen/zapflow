import { z } from 'zod';
import { extractPlaceholders } from '../../lib/template.js';
import { type ConfigField, findAction, findApp, findTrigger, listItems } from '../apps/catalog.js';

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

const config = z.record(z.string(), z.string()).default({});

const BaseZap = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  enabled: z.boolean().default(false),
  trigger: z.object({ app: z.string().min(1), event: z.string().min(1), config }),
  action: z.object({ app: z.string().min(1), type: z.string().min(1), config }),
});

/**
 * Zap input validated against the app catalog: the same rules apply whether the Zap
 * comes from the editor or from the Copilot. Unknown config keys are dropped.
 */
export const ZapInput = BaseZap.superRefine((zap, ctx) => {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });

  const triggerApp = findApp(zap.trigger.app);
  const trigger = findTrigger(zap.trigger.app, zap.trigger.event);
  const actionApp = findApp(zap.action.app);
  const action = findAction(zap.action.app, zap.action.type);

  if (!triggerApp) issue(['trigger', 'app'], `Unknown app "${zap.trigger.app}"`);
  else if (!trigger) issue(['trigger', 'event'], `Unknown trigger "${zap.trigger.event}" for ${triggerApp.name}`);
  if (!actionApp) issue(['action', 'app'], `Unknown app "${zap.action.app}"`);
  else if (!action) issue(['action', 'type'], `Unknown action "${zap.action.type}" for ${actionApp.name}`);
  if (!trigger || !action) return;

  if (zap.enabled) {
    if (!triggerApp!.available) issue(['enabled'], `${triggerApp!.name} is coming soon; this Zap can be saved but not turned on`);
    if (!actionApp!.available) issue(['enabled'], `${actionApp!.name} is coming soon; this Zap can be saved but not turned on`);
  }

  if (action.requiresTrigger && (zap.action.app !== zap.trigger.app || !action.requiresTrigger.includes(zap.trigger.event))) {
    issue(['action', 'type'], `"${action.name}" needs a trigger that provides one: ${action.requiresTrigger.join(', ')}`);
  }

  const available = new Set(trigger.sampleFields.map((f) => f.path));
  checkConfig(trigger.configFields, zap.trigger.config, ['trigger', 'config'], available, issue);
  checkConfig(action.configFields, zap.action.config, ['action', 'config'], available, issue);
}).transform((zap) => ({
  ...zap,
  trigger: { ...zap.trigger, config: pick(zap.trigger.config, findTrigger(zap.trigger.app, zap.trigger.event)!.configFields) },
  action: { ...zap.action, config: pick(zap.action.config, findAction(zap.action.app, zap.action.type)!.configFields) },
}));

export type ZapInput = z.output<typeof ZapInput>;

function checkConfig(
  fields: ConfigField[],
  values: Record<string, string>,
  path: string[],
  sampleFields: Set<string>,
  issue: (path: string[], message: string) => void,
) {
  for (const field of fields) {
    const value = values[field.key]?.trim() ?? '';
    const at = [...path, field.key];
    if (!value) {
      if (field.required) issue(at, `${field.label} is required`);
      continue;
    }
    if (field.type === 'repo' && !REPO.test(value)) issue(at, `${field.label} must look like owner/name`);
    if (field.maxLength && value.length > field.maxLength) issue(at, `${field.label} is too long (max ${field.maxLength})`);
    if (field.list) {
      const items = listItems(value);
      const re = new RegExp(field.list.pattern);
      const bad = items.filter((i) => !re.test(i));
      if (bad.length) issue(at, `Not a valid ${field.list.item}: ${bad.join(', ')}`);
      if (items.length > field.list.maxItems) issue(at, `At most ${field.list.maxItems} items`);
    }
    if (field.supportsTemplate) {
      const unknown = extractPlaceholders(value).filter((p) => !sampleFields.has(p));
      if (unknown.length) issue(at, `Unknown field${unknown.length > 1 ? 's' : ''}: ${unknown.map((u) => `{{${u}}}`).join(', ')}`);
    }
  }
}

function pick(values: Record<string, string>, fields: ConfigField[]): Record<string, string> {
  return Object.fromEntries(fields.filter((f) => values[f.key] !== undefined).map((f) => [f.key, values[f.key]!.trim()]));
}

export const ZapPatch = z.object({ enabled: z.boolean() });
