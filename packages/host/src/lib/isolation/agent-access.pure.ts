import type { AccessDescription, IsolatedAgentName } from './isolation.types.ts';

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

const CODEX_SETTINGS = inside('.codex', [
  '.env',
  '.hook-trust',
  'AGENTS.md',
  'AGENTS.override.md',
  'agents',
  'automations',
  'bin',
  'config.toml',
  'hooks',
  'hooks.json',
  'instructions.md',
  'managed_config.toml',
  'packages',
  'plugins',
  'prompts',
  'rules',
  'skills',
  'vendor_imports',
]);

const CODEX_SOURCED_AT_START = inside('.codex', ['memories', 'shell_snapshots']);

const CODEX_SAVED = inside('.codex', [
  '*.sqlite*',
  'app-server-control',
  'app-server-daemon',
  'archived_sessions',
  'history.jsonl',
  'log',
  'session_index.jsonl',
  'sessions',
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

const GEMINI_SETTINGS = [
  ...inside('.gemini', ['.env', 'AGENTS.md', 'GEMINI.md', 'bin', 'config', 'extensions', 'sandbox', 'settings.json']),
  ...inside('.gemini/antigravity-cli', [
    'bin',
    'builtin',
    'daemon',
    'mcp',
    'persistent_terminals',
    'plugin_cli_shims',
    'plugin_data',
    'settings.json',
    'skills',
    'updater',
  ]),
];

const GEMINI_OTHER_APPLICATIONS = ['.gemini/antigravity', '.gemini/antigravity-ide'];

const GEMINI_SAVED = [
  '.gemini/config/projects',
  ...inside('.gemini/antigravity-cli', [
    'annotations',
    'brain',
    'browser_recordings',
    'cli.log',
    'conversation_summaries.db*',
    'conversations',
    'crashes',
    'history.jsonl',
    'implicit',
    'jetbox_summaries_proto.pb',
    'jetski_state.pbtxt',
    'knowledge',
    'log',
    'media_cas',
    'presence',
    'scratch',
  ]),
];

export const AGENT_ACCESS: Readonly<Record<IsolatedAgentName, AccessDescription>> = {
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
  codex: {
    state: ['.codex'],
    frozen: [...CODEX_SETTINGS, ...CODEX_SOURCED_AT_START],
    hidden: [...CODEX_SAVED, ...CODEX_SOURCED_AT_START],
    hosts: ['chatgpt.com'],
    signInHosts: [],
  },
  antigravity: {
    state: ['.gemini', KEYCHAINS],
    frozen: [KEYCHAINS, ...GEMINI_SETTINGS, ...GEMINI_OTHER_APPLICATIONS],
    hidden: [...GEMINI_SAVED, ...GEMINI_OTHER_APPLICATIONS],
    hosts: ['daily-cloudcode-pa.googleapis.com'],
    signInHosts: ['www.googleapis.com'],
    listens: true,
  },
};
