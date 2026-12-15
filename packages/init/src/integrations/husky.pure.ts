import type { Action, HuskyHook, Integration, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { verifyCommand } from '../plan/verify-command.pure.ts';
import { DRIVE_GUARD } from './skills.pure.ts';

export const DEFAULT_HOOKS: HuskyHook[] = ['pre-commit', 'pre-push'];

interface HookBlock {
  name: string;
  body: string;
}

const q = (command: string): string => `"${command}"`;

function lintStagedConfig(input: PlanInput): string {
  const tsFixers: string[] = [];
  if (has(input, 'oxlint')) tsFixers.push('oxlint --fix --no-error-on-unmatched-pattern');
  if (has(input, 'oxfmt')) tsFixers.push('oxfmt --write --no-error-on-unmatched-pattern');
  const entries: string[] = [];
  if (tsFixers.length) entries.push(`"*.ts": [${tsFixers.map(q).join(', ')}]`);
  if (has(input, 'oxfmt')) {
    entries.push('"*.{js,mjs,cjs,json,md,yml,yaml}": ["oxfmt --write --no-error-on-unmatched-pattern"]');
  }
  if (!entries.length) return '{}\n';
  return `{\n${entries.map((entry) => `  ${entry}`).join(',\n')}\n}\n`;
}

const STOP_ON_EARLIER_FAILURE = '[ $? -eq 0 ] || exit 1';

const whenInstalled = (probe: string, command: string, tool: string): string =>
  `if ${probe}; then\n  ${command} || exit 1\nelse\n  echo "${tool} is not installed, so this hook skips: ${command}" >&2\nfi`;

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

const guarded = (command: string): string => `${STOP_ON_EARLIER_FAILURE}\n${command}\n`;

function hookBlocks(hook: HuskyHook, input: PlanInput): HookBlock[] {
  const { withVerify, without } = COMMANDS[hook];
  const command = has(input, 'verify') ? withVerify : without;
  if (command === undefined) return [];
  const checks = { name: 'checks', body: guarded(command) };
  if (hook === 'pre-commit' && has(input, 'skills')) {
    return [{ name: 'drive', body: guarded(`${DRIVE_GUARD} || exit 1`) }, checks];
  }
  return [checks];
}

export const husky: Integration = {
  id: 'husky',
  label: 'husky — git hooks + commit verification',

  plan(input) {
    const hooks = input.answers.husky?.hooks ?? DEFAULT_HOOKS;
    const actions: Action[] = [
      { kind: 'installDeps', dev: ['husky', 'lint-staged'] },
      { kind: 'mergePackageJson', patch: { scripts: { prepare: 'husky' } } },
      { kind: 'writeFile', path: '.lintstagedrc.json', contents: lintStagedConfig(input), overwrite: true },
    ];
    for (const hook of hooks) {
      for (const block of hookBlocks(hook, input)) {
        actions.push({ kind: 'managedBlock', path: `.husky/${hook}`, comment: 'hash', ...block });
      }
    }
    actions.push({ kind: 'runCommand', command: 'npx', args: ['husky'] });
    return actions;
  },
};
