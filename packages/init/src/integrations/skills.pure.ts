import type { Action, Integration, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import type { SkillsLock } from './skills-lock.types.ts';

const SKILLS_CLI = 'skills@1.9.1';

const SKILL_RUNTIME_DEPS = ['yaml'];

const LOCK_FILE = 'skills-lock.json';

export const INSTALL_COMMAND = {
  command: 'npx',
  args: ['--yes', SKILLS_CLI, 'experimental_install', '--agent', 'claude-code'],
};

const driveSetupCommand = (archgate: boolean) => ({
  command: 'node',
  args: [
    '.agents/skills/drive/scripts/drive.ts',
    'setup',
    '--approve-learnings',
    ...(archgate ? ['--agent-type', 'archgate:developer'] : []),
  ],
});

const COMMIT_MSG_HOOK_FILE = '.husky/commit-msg';

const COMMENT_CHAR_COMMAND = { command: 'git', args: ['config', 'core.commentChar', ';'] };

const SCRIPTS_THAT_DRIVE_CHANGES = ['check:docs'];

const DRIVE_SETUP_WRITES = [
  'docs/drive/README.md',
  'docs/drive/binding.yml',
  'docs/drive/enforcers.yml',
  'docs/drive/profiles.md',
  'docs/drive/project.yml',
  'docs/drive/review.md',
];

const COMMIT_MSG_HOOK = [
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

const GITIGNORE_LINES = ['.worktrees/', '/.scratch/'];

export const DRIVE_GUARD = 'node .agents/skills/drive/scripts/drive.ts guard';

export const LEARNINGS_STORE = 'docs/agents/skill-home/learnings/drive';

const LEARNINGS_STORE_KEEP = `${LEARNINGS_STORE}/.gitkeep`;

export const LEARNINGS_CHECK = 'node .agents/skills/learnings/scripts/learnings.ts check';

function formatLock(lock: SkillsLock): string {
  const skills = Object.fromEntries(Object.entries(lock.skills).sort(([a], [b]) => a.localeCompare(b)));
  return `${JSON.stringify({ version: lock.version, skills }, null, 2)}\n`;
}

const eatsHeadings = (commentString: string): boolean => commentString.startsWith('#');

function commentCharActions(input: PlanInput): Action[] {
  return eatsHeadings(input.facts.commentString) ? [{ kind: 'runCommand', ...COMMENT_CHAR_COMMAND }] : [];
}

export const skills: Integration = {
  id: 'skills',
  label: 'skills — curated agent skills pinned by commit, drive set up for worktrees',

  plan(input) {
    const lock = formatLock(JSON.parse(input.bundle.skillsLock) as SkillsLock);
    return [
      { kind: 'installDeps', dev: [...SKILL_RUNTIME_DEPS] },
      { kind: 'appendLines', path: '.gitignore', lines: GITIGNORE_LINES },
      { kind: 'writeFile', path: LOCK_FILE, contents: lock, overwrite: false },
      { kind: 'writeFile', path: LEARNINGS_STORE_KEEP, contents: '', overwrite: false },
      { kind: 'appendLines', path: '.gitattributes', lines: ['* text=auto eol=lf'] },
      { kind: 'runCommand', ...INSTALL_COMMAND },
      { kind: 'normalizeLineEndings', dir: '.agents/skills' },
      {
        kind: 'runCommand',
        ...driveSetupCommand(has(input, 'archgate')),
        writes: DRIVE_SETUP_WRITES,
        keepsScripts: SCRIPTS_THAT_DRIVE_CHANGES,
      },
      { kind: 'writeFile', path: COMMIT_MSG_HOOK_FILE, contents: COMMIT_MSG_HOOK, overwrite: true },
      ...commentCharActions(input),
    ];
  },
};
