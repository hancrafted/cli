import type { PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';

const quoted = (command: string): string => `"${command}"`;

export function lintStagedConfig(input: PlanInput): string | undefined {
  const tsFixers: string[] = [];
  if (has(input, 'oxlint')) tsFixers.push('oxlint --fix --no-error-on-unmatched-pattern');
  if (has(input, 'oxfmt')) tsFixers.push('oxfmt --write --no-error-on-unmatched-pattern');
  const entries: string[] = [];
  if (tsFixers.length) entries.push(`"*.ts": [${tsFixers.map(quoted).join(', ')}]`);
  if (has(input, 'oxfmt')) {
    entries.push('"*.{js,mjs,cjs,json,md,yml,yaml}": ["oxfmt --write --no-error-on-unmatched-pattern"]');
  }
  if (!entries.length) return undefined;
  return `{\n${entries.map((entry) => `  ${entry}`).join(',\n')}\n}\n`;
}
