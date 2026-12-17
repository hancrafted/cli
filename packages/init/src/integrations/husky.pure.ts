import type { Action, HuskyHook, Integration, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { verifyCommand } from '../plan/verify-command.pure.ts';
import { lintStagedConfig } from './lint-staged.pure.ts';
import { DRIVE_GUARD } from './skills.pure.ts';

export const DEFAULT_HOOKS: HuskyHook[] = ['pre-commit', 'pre-push'];

const HOOK_HINTS: Record<HuskyHook, { withVerify: string; without: string }> = {
  'pre-commit': {
    withVerify: 'verify commit — autofix staged + checks',
    without: 'lint-staged — autofix staged files, with oxlint or oxfmt chosen',
  },
  'pre-push': {
    withVerify: 'verify push — full checks, slow lane for the branch',
    without: 'no check: pre-push runs verify push only with verify selected',
  },
};

export const hookOptions = (withVerify: boolean): { value: HuskyHook; label: string; hint: string }[] =>
  DEFAULT_HOOKS.map((hook) => ({
    value: hook,
    label: hook,
    hint: withVerify ? HOOK_HINTS[hook].withVerify : HOOK_HINTS[hook].without,
  }));

interface HookBlock {
  name: string;
  body: string;
}

export const UNSAFE_FOLDER_CHARACTERS = /["$`\\'\n]/;

const PLAIN_WORD = /^[\w@%+=:,./~-]+$/;

const shellWord = (word: string): string => (PLAIN_WORD.test(word) ? word : `"${word}"`);

export const huskyFolder = (folder: string): string => (folder === '' ? '.husky' : `${folder}/.husky`);

const FOLDER_PREPARE_START = 'cd ..';

export const isFolderPrepare = (script: string): boolean => script.startsWith(FOLDER_PREPARE_START);

const prepareScript = (folder: string): string => {
  if (folder === '') return 'husky';
  const up = folder.split('/').map(() => '..');
  return `cd ${up.join('/')} && husky ${shellWord(huskyFolder(folder))}`;
};

const moveIntoFolder = (folder: string): string =>
  folder === '' ? '' : `cd "$(git rev-parse --show-toplevel)"/${shellWord(folder)} || exit 1\n`;

const huskyRun = (folder: string): Action =>
  folder === ''
    ? { kind: 'runCommand', command: 'npx', args: ['husky'] }
    : { kind: 'runCommand', command: 'npm', args: ['run', 'prepare'] };

const STOP_ON_EARLIER_FAILURE_UNLESS_SH_E =
  'hancrafted_status=$?; case $- in *e*) ;; *) [ "$hancrafted_status" -eq 0 ] || exit "$hancrafted_status" ;; esac';

const exitOnFailure = (command: string): string => `${command} || exit $?`;

const whenInstalled = (probe: string, command: string, tool: string): string =>
  `if ${probe}; then\n  ${exitOnFailure(command)}\nelse\n  echo "${tool} is not installed, so this hook skips: ${command}" >&2\nfi`;

const hancrafted = (plan: 'commit' | 'push'): string =>
  whenInstalled('command -v hancrafted >/dev/null 2>&1', verifyCommand(plan, '--from-hook'), 'hancrafted');

const LINT_STAGED = whenInstalled(
  '[ -x node_modules/.bin/lint-staged ]',
  'node_modules/.bin/lint-staged',
  'lint-staged',
);

const COMMANDS: Record<HuskyHook, { withVerify: string; without?: string }> = {
  'pre-commit': { withVerify: hancrafted('commit'), without: LINT_STAGED },
  'pre-push': { withVerify: hancrafted('push') },
};

const guarded = (command: string, folder: string): string =>
  `${STOP_ON_EARLIER_FAILURE_UNLESS_SH_E}\n${moveIntoFolder(folder)}${command}\n`;

function hookCommand(hook: HuskyHook, input: PlanInput): string | undefined {
  const { withVerify, without } = COMMANDS[hook];
  if (has(input, 'verify')) return withVerify;
  return lintStagedConfig(input) === undefined ? undefined : without;
}

function hookBlocks(hook: HuskyHook, input: PlanInput): HookBlock[] {
  const { gitFolder } = input.facts;
  const command = hookCommand(hook, input);
  const checks = command === undefined ? [] : [{ name: 'checks', body: guarded(command, gitFolder) }];
  if (hook === 'pre-commit' && has(input, 'skills')) {
    return [{ name: 'drive', body: guarded(exitOnFailure(DRIVE_GUARD), gitFolder) }, ...checks];
  }
  return checks;
}

export const husky: Integration = {
  id: 'husky',
  label: 'husky — git hooks + commit verification',

  plan(input) {
    const hooks = input.answers.husky?.hooks ?? DEFAULT_HOOKS;
    const stagedConfig = lintStagedConfig(input);
    const lintStagedConfigFile: Action[] =
      stagedConfig === undefined
        ? []
        : [{ kind: 'writeFile', path: '.lintstagedrc.json', contents: stagedConfig, overwrite: true }];
    const actions: Action[] = [
      { kind: 'installDeps', dev: ['husky', ...(stagedConfig === undefined ? [] : ['lint-staged'])] },
      { kind: 'mergePackageJson', patch: { scripts: { prepare: prepareScript(input.facts.gitFolder) } } },
      ...lintStagedConfigFile,
      { kind: 'appendLines', path: '.gitattributes', lines: ['.husky/* text eol=lf'] },
    ];
    for (const hook of hooks) {
      for (const block of hookBlocks(hook, input)) {
        actions.push({ kind: 'managedBlock', path: `.husky/${hook}`, comment: 'hash', ...block });
      }
    }
    actions.push(huskyRun(input.facts.gitFolder));
    return actions;
  },
};
