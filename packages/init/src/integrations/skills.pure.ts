import type { Action, Integration, PlanInput } from '../plan/plan.types.ts';
import { formatLock, parseSkillsLock } from './skills-lock.pure.ts';
import {
  COMMENT_CHAR_COMMAND,
  COMMIT_MSG_HOOK,
  COMMIT_MSG_HOOK_FILE,
  DRIVE_SETUP_COMMAND,
  DRIVE_SETUP_WRITES,
  GITIGNORE_LINES,
  INSTALL_COMMAND,
  LEARNINGS_STORE_KEEP,
  LOCK_FILE,
  SKILL_RUNTIME_DEPS,
} from './skills-template.pure.ts';

const eatsHeadings = (commentString: string): boolean => commentString.startsWith('#');

function commentCharActions(ctx: PlanInput): Action[] {
  return eatsHeadings(ctx.facts.commentString) ? [{ kind: 'runCommand', ...COMMENT_CHAR_COMMAND }] : [];
}

export const skills: Integration = {
  id: 'skills',
  label: 'skills — curated agent skills pinned by commit, drive set up for worktrees',

  plan(ctx) {
    const lock = formatLock(parseSkillsLock(ctx.bundle.skillsLock));
    return [
      { kind: 'installDeps', dev: [...SKILL_RUNTIME_DEPS] },
      { kind: 'appendLines', path: '.gitignore', lines: GITIGNORE_LINES },
      { kind: 'writeFile', path: LOCK_FILE, contents: lock, overwrite: false },
      { kind: 'writeFile', path: LEARNINGS_STORE_KEEP, contents: '', overwrite: false },
      { kind: 'appendLines', path: '.gitattributes', lines: ['* text=auto eol=lf'] },
      { kind: 'runCommand', ...INSTALL_COMMAND },
      { kind: 'normalizeLineEndings', dir: '.agents/skills' },
      { kind: 'runCommand', ...DRIVE_SETUP_COMMAND, writes: DRIVE_SETUP_WRITES },
      { kind: 'writeFile', path: COMMIT_MSG_HOOK_FILE, contents: COMMIT_MSG_HOOK, overwrite: true },
      ...commentCharActions(ctx),
    ];
  },
};
