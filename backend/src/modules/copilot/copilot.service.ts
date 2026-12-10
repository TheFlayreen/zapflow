import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { logger } from '../../lib/logger.js';
import { listAdminRepos } from '../github/github.client.js';
import { getGithubToken } from '../users/user.service.js';
import { ZapInput } from '../zaps/zap.schema.js';
import { COPILOT_SYSTEM_PROMPT, copilotUserMessage } from './copilot.prompt.js';

export const COPILOT_MODEL = 'claude-opus-5-5';

const pairs = z.array(z.object({ key: z.string(), value: z.string() }));

/** What the model must return. Generic {key, value} pairs keep the schema catalog-independent. */
export const ModelDraft = z.object({
  name: z.string(),
  trigger: z.object({ app: z.string(), event: z.string(), config: pairs }),
  action: z.object({ app: z.string(), type: z.string(), config: pairs }),
  explanation: z.string(),
});
export type ModelDraft = z.infer<typeof ModelDraft>;

export interface CopilotDraft {
  draft: {
    name: string;
    enabled: false;
    trigger: { app: string; event: string; config: Record<string, string> };
    action: { app: string; type: string; config: Record<string, string> };
  };
  explanation: string;
  /** Validation issues the user must fix in the editor (e.g. no repository chosen yet). */
  issues: { path: string; message: string }[];
}

let client: Anthropic | undefined;
// Key comes through env.ts like all config (unset: the SDK reports missing credentials -> 503).
const getClient = () => (client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }));

/**
 * Natural language → draft Zap. One structured-output call; the result goes
 * through the same ZapInput validation as the editor and is always disabled.
 * Nothing is saved here: the user reviews the draft and saves it themselves.
 */
export async function draftZap(userId: string, request: string): Promise<CopilotDraft> {
  const repos = await getGithubToken(userId)
    .then(listAdminRepos)
    .then((list) => list.map((r) => r.fullName))
    .catch((err: unknown) => {
      logger.warn({ err }, 'Copilot: could not list repos, continuing without them');
      return [] as string[];
    });

  let response;
  try {
    response = await getClient().beta.messages.parse({
      model: COPILOT_MODEL,
      max_tokens: 16000,
      // On a safety decline the API retries on a fallback model inside the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      // Small extraction task: low effort keeps it fast; thinking stays adaptive (always on for this model).
      output_config: { effort: 'low', format: betaZodOutputFormat(ModelDraft) },
      system: [{ type: 'text', text: COPILOT_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: copilotUserMessage(request, repos) }],
    });
  } catch (err) {
    throw toHttpError(err);
  }

  if (response.stop_reason === 'refusal') {
    throw new HttpError(422, "Copilot can't help with that request. Try describing a trigger and an action.");
  }
  if (response.stop_reason === 'max_tokens' || !response.parsed_output) {
    throw new HttpError(502, 'Copilot returned an incomplete draft. Please try again.');
  }
  return toDraft(response.parsed_output);
}

/** Exported for tests: model output → editor draft + the issues the editor will show. */
export function toDraft(out: ModelDraft): CopilotDraft {
  const record = (list: { key: string; value: string }[]) => Object.fromEntries(list.map((p) => [p.key, p.value]));
  const draft = {
    name: out.name,
    enabled: false as const,
    trigger: { app: out.trigger.app, event: out.trigger.event, config: record(out.trigger.config) },
    action: { app: out.action.app, type: out.action.type, config: record(out.action.config) },
  };
  const checked = ZapInput.safeParse(draft);
  if (checked.success) {
    // Normalized (unknown keys dropped, trimmed), still disabled.
    return { draft: { ...checked.data, enabled: false }, explanation: out.explanation, issues: [] };
  }
  const issues = checked.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  return { draft, explanation: out.explanation, issues };
}

function toHttpError(err: unknown): HttpError {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return new HttpError(503, 'Copilot is not configured: the Anthropic API key is missing or invalid.');
  }
  if (err instanceof Anthropic.RateLimitError) return new HttpError(429, 'Copilot is busy right now. Try again in a minute.');
  if (err instanceof Anthropic.APIError) {
    logger.warn({ status: err.status, message: err.message }, 'Copilot API error');
    return new HttpError(502, 'Copilot is unavailable right now. Please try again.');
  }
  if (err instanceof Anthropic.AnthropicError) {
    // e.g. no credentials at all: the SDK fails before sending the request.
    logger.warn({ message: err.message }, 'Copilot client error');
    return new HttpError(503, 'Copilot is not configured: set ANTHROPIC_API_KEY in backend/.env.');
  }
  return err instanceof HttpError ? err : new HttpError(500, 'Copilot failed unexpectedly.');
}
