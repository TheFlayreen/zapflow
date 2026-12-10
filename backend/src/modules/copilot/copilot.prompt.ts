import { APPS } from '../apps/catalog.js';

/**
 * The catalog the model may choose from, trimmed to what it needs. Built once:
 * the system prompt is identical on every request, so it stays cacheable.
 */
const catalogForModel = APPS.map((app) => ({
  id: app.id,
  name: app.name,
  available: app.available,
  triggers: app.triggers.map((t) => ({
    id: t.id,
    name: t.name,
    config: t.configFields.map((f) => ({ key: f.key, label: f.label, required: f.required })),
    fields: t.sampleFields.map((f) => ({ placeholder: `{{${f.path}}}`, label: f.label })),
  })),
  actions: app.actions.map((a) => ({
    id: a.id,
    name: a.name,
    ...(a.requiresTrigger && { requiresTrigger: a.requiresTrigger }),
    config: a.configFields.map((f) => ({
      key: f.key,
      label: f.label,
      required: f.required,
      ...(f.supportsTemplate && { acceptsPlaceholders: true }),
      ...(f.list && { format: `comma-separated list of ${f.list.item}s, at most ${f.list.maxItems}` }),
    })),
  })),
}));

export const COPILOT_SYSTEM_PROMPT = `You draft automations ("Zaps") for ZapFlow, a small workflow automation app.
A Zap is one trigger (when something happens in an app) plus one action (do something in an app).
The user describes what they want in plain language; you turn it into a draft Zap that they will review in an editor
before saving it. You never turn a Zap on: the user does that.

Use only apps, trigger ids, action ids and config keys from this catalog:
${JSON.stringify(catalogForModel, null, 2)}

How to fill the draft:
- Pick the trigger and action that match the request. Apps with "available": false are coming soon: you may still
  draft with them if that is clearly what the user asked for, and say in the explanation that they can't run yet.
- Config is a list of {key, value} pairs, using the keys listed for the chosen trigger/action.
- "repo" must be "owner/name". Use one of the user's repositories (listed in their message) when the request names
  or clearly implies one; otherwise use an empty string so the user picks it in the editor. Never invent a repository.
- For text that accepts placeholders, write a short, friendly message in the language of the user's request. You may
  use only the placeholders listed under the trigger's "fields", written exactly as shown, e.g. {{pull_request.user.login}}.
  When the user asks for something like "thank them", address the PR author by placeholder.
- Fields with a "format" are plain comma-separated values without placeholders. Reviewers must be real GitHub
  usernames the user gave you; if they gave none, leave the value empty so they fill it in.
- Name the Zap in a few words, e.g. "Thank PR authors".
- explanation: one or two sentences for the user saying what the Zap will do and anything they still need to fill in.
- If the request isn't an automation you can express with this catalog, pick the closest draft and say plainly in
  the explanation what doesn't fit.`;

export function copilotUserMessage(request: string, repos: string[]): string {
  const repoList = repos.length ? repos.map((r) => `- ${r}`).join('\n') : '(none found)';
  return `My repositories:\n${repoList}\n\nWhat I want:\n${request}`;
}
