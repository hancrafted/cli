import type { HuskyHook, IntegrationId } from '../plan/plan.types.ts';
import { verifyCommand } from '../plan/verify-command.pure.ts';
import { DRIVE_GUARD } from './skills-template.pure.ts';

const q = (command: string): string => `"${command}"`;

export function lintStagedConfig(selected: IntegrationId[]): string {
  const tsFixers: string[] = [];
  if (selected.includes('oxlint')) tsFixers.push('oxlint --fix --no-error-on-unmatched-pattern');
  if (selected.includes('oxfmt')) tsFixers.push('oxfmt --write --no-error-on-unmatched-pattern');
  const entries: string[] = [];
  if (tsFixers.length) entries.push(`"*.ts": [${tsFixers.map(q).join(', ')}]`);
  if (selected.includes('oxfmt')) {
    entries.push('"*.{js,mjs,cjs,json,md,yml,yaml}": ["oxfmt --write --no-error-on-unmatched-pattern"]');
  }
  if (!entries.length) return '{}\n';
  return `{\n${entries.map((entry) => `  ${entry}`).join(',\n')}\n}\n`;
}

const COMMANDS: Record<HuskyHook, { withVerify: string; without: string }> = {
  'pre-commit': { withVerify: `${verifyCommand('commit', '--from-hook')}\n`, without: 'npx lint-staged\n' },
  'pre-push': { withVerify: `${verifyCommand('push', '--from-hook')}\n`, without: 'npx tsc --noEmit\n' },
};

function hookCommand(hook: HuskyHook, selected: IntegrationId[]): string {
  const { withVerify, without } = COMMANDS[hook];
  return selected.includes('verify') ? withVerify : without;
}

export interface HookBlock {
  name: string;
  body: string;
}

export function hookBlocks(hook: HuskyHook, selected: IntegrationId[]): HookBlock[] {
  const checks = { name: 'checks', body: hookCommand(hook, selected) };
  if (hook === 'pre-commit' && selected.includes('skills')) return [{ name: 'drive', body: DRIVE_GUARD }, checks];
  return [checks];
}
