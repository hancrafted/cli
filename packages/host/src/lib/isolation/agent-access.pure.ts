import type { IsolatedAgentName } from '@hancrafted/kernel';
import type { AccessDescription } from './isolation.types.ts';

const KEYCHAINS = 'Library/Keychains';

const inside = (folder: string, names: readonly string[]): string[] => names.map((name) => `${folder}/${name}`);

const CLAUDE_SETTINGS = inside('.claude', [
  '.agents',
  '.claude',
  '.claude.json',
  '.vscode',
  'CLAUDE.md',
  'agent-memory',
  'agents',
  'chrome',
  'commands',
  'daemon',
  'hooks',
  'ide',
  'local',
  'output-styles',
  'plugins',
  'policy-limits.json',
  'pstack-models.md',
  'remote-settings.json',
  'rm-guard',
  'rules',
  'settings.json',
  'settings.json.bak',
  'settings.local.json',
  'skills',
  'skills-lock.json',
  'statusline-command.sh',
]);

const CLAUDE_SOURCED_AT_START = inside('.claude', ['session-env', 'shell-snapshots']);

const CLAUDE_SAVED = inside('.claude', [
  'backups',
  'debug',
  'feedback',
  'file-history',
  'gh-pr-status-cache.json',
  'history.jsonl',
  'image-cache',
  'jobs',
  'paste-cache',
  'plans',
  'projects',
  'sessions',
  'spares',
  'state',
  'tasks',
  'teams',
  'telemetry',
  'todos',
  'uploads',
]);

const COPILOT_SETTINGS = [
  ...inside('.copilot', [
    'agents',
    'config.json',
    'copilot-instructions.md',
    'extensions',
    'hooks',
    'installed-plugins',
    'instructions',
    'lsp-config.json',
    'mcp-config.json',
    'mcp-oauth-config',
    'permissions-config.json',
    'plugin-data',
    'pstack-models.md',
    'servers',
    'settings.json',
    'skills',
    'statusline.sh',
  ]),
  ...inside('Library/Caches/copilot', [
    'managed-settings',
    'marketplaces',
    'mcp-tools',
    'pkg',
    'tgrep-runtime-v2',
    'tgrep-shared',
  ]),
];

const COPILOT_LIVE_TOKENS = inside('.copilot', ['ide', 'run']);

const COPILOT_SAVED = inside('.copilot', [
  'agent-inbox-index',
  'chats',
  'command-history-state.json',
  'data.db*',
  'logs',
  'media-cache',
  'open-sessions-state.json',
  'platform-cache.db*',
  'repo-metadata-cache.db*',
  'session-state',
  'session-store.db*',
  'sidebar-sessions-state',
  'telemetry',
]);

export const AGENT_ACCESS: Readonly<Record<Exclude<IsolatedAgentName, 'fake'>, AccessDescription>> = {
  claude: {
    state: ['.claude', '.claude.json', KEYCHAINS],
    frozen: [KEYCHAINS, '.claude.json', ...CLAUDE_SETTINGS, ...CLAUDE_SOURCED_AT_START],
    hidden: [...CLAUDE_SAVED, ...CLAUDE_SOURCED_AT_START],
    hosts: ['api.anthropic.com'],
    signInHosts: ['platform.claude.com'],
  },
  copilot: {
    state: ['.copilot', 'Library/Caches/copilot', KEYCHAINS],
    frozen: [KEYCHAINS, ...COPILOT_SETTINGS, ...COPILOT_LIVE_TOKENS],
    hidden: [...COPILOT_SAVED, ...COPILOT_LIVE_TOKENS],
    hosts: ['api.individual.githubcopilot.com', 'api.business.githubcopilot.com', 'api.enterprise.githubcopilot.com'],
    signInHosts: ['api.github.com'],
  },
};
