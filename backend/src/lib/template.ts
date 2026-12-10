/**
 * Field mapping: `{{path.to.value}}` placeholders resolved against a payload.
 * Deliberately tiny: no expressions, no helpers, nothing evaluated.
 * Missing values render as an empty string so a comment never shows "undefined".
 */
const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*)\s*\}\}/g;

export function extractPlaceholders(template: string): string[] {
  return [...new Set([...template.matchAll(PLACEHOLDER)].map((m) => m[1]!))];
}

export function resolvePath(payload: unknown, path: string): unknown {
  let current: unknown = payload;
  for (const key of path.split('.')) {
    // Own properties only: `{{constructor.name}}` or `{{__proto__}}` must not leak internals.
    if (current === null || typeof current !== 'object' || !Object.hasOwn(current, key)) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

export function renderTemplate(template: string, payload: unknown): string {
  return template.replace(PLACEHOLDER, (_match, path: string) => {
    const value = resolvePath(payload, path);
    if (value === undefined || value === null) return '';
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  });
}
