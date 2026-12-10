/**
 * The app catalog: which apps, triggers and actions exist, and what each one
 * needs configured. It is the single contract shared by the picker UI
 * (GET /api/apps), Zap validation, the runner and the Copilot prompt.
 *
 * Only GitHub is `available`. The others are listed so the product reads as a
 * multi-tool automation app, but Zaps using them can't be enabled.
 */

export type ConfigFieldType = 'repo' | 'text' | 'textarea';

export interface ConfigField {
  key: string;
  label: string;
  type: ConfigFieldType;
  required: boolean;
  placeholder?: string;
  help?: string;
  /** Accepts {{placeholders}} from the trigger's sample fields (field mapping). */
  supportsTemplate?: boolean;
  maxLength?: number;
}

export interface SampleField {
  /** Dot path into the trigger payload, used as {{path}}. */
  path: string;
  label: string;
  example: string;
}

export interface TriggerDef {
  id: string;
  name: string;
  description: string;
  configFields: ConfigField[];
  sampleFields: SampleField[];
}

export interface ActionDef {
  id: string;
  name: string;
  description: string;
  configFields: ConfigField[];
  /** Trigger ids (same app) this action needs context from, e.g. a PR to comment on. */
  requiresTrigger?: string[];
}

export interface AppDef {
  id: string;
  name: string;
  description: string;
  /** Brand color for the app tile. */
  color: string;
  available: boolean;
  triggers: TriggerDef[];
  actions: ActionDef[];
}

const repoField: ConfigField = {
  key: 'repo',
  label: 'Repository',
  type: 'repo',
  required: true,
  placeholder: 'owner/name',
  help: 'A repository you administer: ZapFlow adds a webhook to it.',
};

export const APPS: readonly AppDef[] = [
  {
    id: 'github',
    name: 'GitHub',
    description: 'Pull requests, issues and code review.',
    color: '#24292f',
    available: true,
    triggers: [
      {
        id: 'pull_request.opened',
        name: 'Pull request opened',
        description: 'Runs when a new pull request is opened in the repository.',
        configFields: [repoField],
        sampleFields: [
          { path: 'pull_request.title', label: 'PR title', example: 'Fix typo in README' },
          { path: 'pull_request.number', label: 'PR number', example: '42' },
          { path: 'pull_request.html_url', label: 'PR URL', example: 'https://github.com/octo/repo/pull/42' },
          { path: 'pull_request.user.login', label: 'PR author', example: 'octocat' },
          { path: 'pull_request.head.ref', label: 'Source branch', example: 'fix/readme' },
          { path: 'pull_request.base.ref', label: 'Target branch', example: 'main' },
          { path: 'repository.full_name', label: 'Repository', example: 'octo/repo' },
        ],
      },
    ],
    actions: [
      {
        id: 'pull_request.comment',
        name: 'Comment on pull request',
        description: 'Posts a comment on the pull request that triggered the Zap, as you.',
        requiresTrigger: ['pull_request.opened'],
        configFields: [
          {
            key: 'body',
            label: 'Comment',
            type: 'textarea',
            required: true,
            placeholder: 'Thanks for the PR, @{{pull_request.user.login}}!',
            supportsTemplate: true,
            maxLength: 10_000,
          },
        ],
      },
    ],
  },
  comingSoon('gitlab', 'GitLab', 'Merge requests and CI pipelines.', '#fc6d26', 'Merge request opened', 'Comment on merge request'),
  comingSoon('jira', 'Jira', 'Issues and sprints.', '#0052cc', 'Issue created', 'Create issue'),
  comingSoon('linear', 'Linear', 'Issue tracking for product teams.', '#5e6ad2', 'Issue created', 'Create issue'),
  comingSoon('slack', 'Slack', 'Team messaging.', '#4a154b', 'New message in channel', 'Send channel message'),
  comingSoon('sentry', 'Sentry', 'Error monitoring.', '#362d59', 'New issue', 'Resolve issue'),
];

function comingSoon(id: string, name: string, description: string, color: string, trigger: string, action: string): AppDef {
  const slug = (s: string) => s.toLowerCase().replace(/\s+/g, '_');
  return {
    id,
    name,
    description,
    color,
    available: false,
    triggers: [{ id: slug(trigger), name: trigger, description: `${name}: ${trigger}.`, configFields: [], sampleFields: [] }],
    actions: [{ id: slug(action), name: action, description: `${name}: ${action}.`, configFields: [] }],
  };
}

export function findApp(appId: string): AppDef | undefined {
  return APPS.find((a) => a.id === appId);
}

export function findTrigger(appId: string, triggerId: string): TriggerDef | undefined {
  return findApp(appId)?.triggers.find((t) => t.id === triggerId);
}

export function findAction(appId: string, actionId: string): ActionDef | undefined {
  return findApp(appId)?.actions.find((a) => a.id === actionId);
}
