import type { Variables } from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

export const PLANTED = 'planted-secret';

export const PLAIN_SHELL: Variables = {
  HOME: '/home/someone',
  USER: 'someone',
  LOGNAME: 'someone',
  SHELL: '/bin/zsh',
  TERM: 'xterm-256color',
  TZ: 'UTC',
  LANG: 'en_US.UTF-8',
  LC_ALL: 'en_US.UTF-8',
  PATH: '/usr/bin:/bin',
};

export const SECRETS: Variables = Object.fromEntries(
  [
    'ANTHROPIC_API_KEY',
    'CLAUDE_CODE_OAUTH_TOKEN',
    'COPILOT_GITHUB_TOKEN',
    'OPENAI_API_KEY',
    'CODEX_API_KEY',
    'GEMINI_API_KEY',
    'GH_TOKEN',
    'GITHUB_TOKEN',
    'NPM_TOKEN',
  ].map((name) => [name, PLANTED]),
);

export const ORDINARY_SHELL: Variables = { ...PLAIN_SHELL, TMPDIR: '/tmp', EDITOR: 'vi', ...SECRETS };

export const UNLEASHED: readonly string[] = [
  '--dangerously-skip-permissions',
  '--allow-dangerously-skip-permissions',
  '--dangerously-bypass-approvals-and-sandbox',
  '--allow-all',
  '--allow-all-tools',
  '--allow-all-paths',
  '--allow-all-urls',
  '--yolo',
  'bypassPermissions',
  'danger-full-access',
];
