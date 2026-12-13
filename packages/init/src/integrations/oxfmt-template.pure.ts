import { formatJson } from '../plan/json-format.pure.ts';
import type { JsonObject, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { HARNESS_IGNORES } from './oxlint-template.pure.ts';

export function oxfmtConfig(input: PlanInput): string {
  const ignorePatterns = [...HARNESS_IGNORES, 'node_modules/**', 'dist/**', 'coverage/**'];
  if (has(input, 'archgate')) ignorePatterns.push('.archgate/**/*.ts');
  const config: JsonObject = {
    $schema: './node_modules/oxfmt/configuration_schema.json',
    printWidth: 120,
    singleQuote: true,
    sortImports: {},
    sortPackageJson: false,
    ignorePatterns,
  };
  return formatJson(config);
}
