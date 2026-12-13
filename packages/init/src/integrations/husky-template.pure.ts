import type { HuskyHook, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { verifyCommand } from '../plan/verify-command.pure.ts';
import { DRIVE_GUARD } from './skills-template.pure.ts';
import type { HookBlock } from './husky-template.types.ts';

const q = (command: string): string => `"${command}"`;

export function lintStagedConfig(input: PlanInput): string {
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

const COMMANDS: Record<HuskyHook, { withVerify: string; without: string }> = {
  'pre-commit': { withVerify: `${verifyCommand('commit', '--from-hook')}\n`, without: 'npx lint-staged\n' },
  'pre-push': { withVerify: `${verifyCommand('push', '--from-hook')}\n`, without: 'npx tsc --noEmit\n' },
};

function hookCommand(hook: HuskyHook, input: PlanInput): string {
  const { withVerify, without } = COMMANDS[hook];
  return has(input, 'verify') ? withVerify : without;
}

export function hookBlocks(hook: HuskyHook, input: PlanInput): HookBlock[] {
  const checks = { name: 'checks', body: hookCommand(hook, input) };
  if (hook === 'pre-commit' && has(input, 'skills')) return [{ name: 'drive', body: DRIVE_GUARD }, checks];
  return [checks];
}
