import type { CuratedSource } from './skills-lock.types.ts';
import { SKILLS_CLI } from './skills-lock.pure.ts';

const HANCRAFTED = ['commit', 'to-review', 'cleanup', 'drive', 'learnings'];

const MATT_POCOCK = [
  'ask-matt',
  'code-review',
  'codebase-design',
  'diagnosing-bugs',
  'domain-modeling',
  'grill-me',
  'grill-with-docs',
  'grilling',
  'handoff',
  'implement',
  'implement-spec',
  'improve-codebase-architecture',
  'pr',
  'prototype',
  'research',
  'retro',
  'tdd',
  'teach',
  'to-questionnaire',
  'to-spec',
  'to-tickets',
  'triage',
  'wait-what',
  'wayfinder',
  'wizard',
  'writing-for-agents',
];

export const CURATED: CuratedSource[] = [
  { source: 'hancrafted/skills', skills: HANCRAFTED },
  { source: 'hancrafted/markdown-harness', skills: ['markdown-harness'] },
  { source: 'mattpocock/skills', skills: MATT_POCOCK },
];

export const SKILL_RUNTIME_DEPS = ['yaml'];

export const LOCK_FILE = 'skills-lock.json';

export const INSTALL_COMMAND = {
  command: 'npx',
  args: ['--yes', SKILLS_CLI, 'experimental_install', '--agent', 'claude-code'],
};

export const DRIVE_SETUP_COMMAND = {
  command: 'node',
  args: ['.agents/skills/drive/scripts/drive.ts', 'setup', '--approve-learnings', '--agent-type', 'archgate:developer'],
};

export const COMMIT_MSG_HOOK_FILE = '.husky/commit-msg';

export const COMMENT_CHAR_COMMAND = { command: 'git', args: ['config', 'core.commentChar', ';'] };

export const DRIVE_SETUP_WRITES = [
  'docs/drive/README.md',
  'docs/drive/binding.yml',
  'docs/drive/enforcers.yml',
  'docs/drive/profiles.md',
  'docs/drive/project.yml',
  'docs/drive/review.md',
];

export const COMMIT_MSG_HOOK = [
  '# Managed by the `commit` skill — rewritten by `/commit --setup-husky`.',
  "# Edit the skill's contract, not this file.",
  '#',
  '# Delegates to the gate that ships inside the skill, so the enforced contract',
  '# and the documented contract cannot drift apart.',
  'root=$(git rev-parse --show-toplevel) || exit 1',
  '',
  "for gate in '.agents/skills/commit/scripts/commit-msg' 'skills/commit/scripts/commit-msg'; do",
  '  if [ -f "$root/$gate" ]; then',
  '    exec sh "$root/$gate" "$1"',
  '  fi',
  'done',
  '',
  'echo "✖ commit gate not found — the commit skill is not installed where this hook expects it." >&2',
  'echo "  looked for: .agents/skills/commit/scripts/commit-msg" >&2',
  'echo "         and: skills/commit/scripts/commit-msg" >&2',
  'echo "  install it with: npx skills add hancrafted/skills" >&2',
  'echo "  project scope, and never --copy — copy mode breaks the single canonical path." >&2',
  'exit 1',
]
  .join('\n')
  .concat('\n');

export const GITIGNORE_LINES = ['.worktrees/', '.scratch/'];

export const DRIVE_GUARD = 'node .agents/skills/drive/scripts/drive.ts guard';

export const LEARNINGS_STORE_KEEP = 'docs/agents/skill-home/learnings/drive/.gitkeep';
