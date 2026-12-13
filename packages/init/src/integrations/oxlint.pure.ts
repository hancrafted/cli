import { formatJson } from '../plan/json-format.pure.ts';
import type { CleanCodeRuleId, Integration, JsonObject, PlanInput } from '../plan/plan.types.ts';
import { ignoredPaths } from './ignores.pure.ts';

const RULE_LIMITS: Record<CleanCodeRuleId, number> = {
  complexity: 7,
  'max-lines-per-function': 30,
  'max-params': 3,
  'max-depth': 3,
  'max-lines': 250,
};

export const ALL_CLEAN_CODE_RULES = Object.keys(RULE_LIMITS) as CleanCodeRuleId[];

function oxlintConfig(rules: CleanCodeRuleId[], input: PlanInput): string {
  const config: JsonObject = {
    $schema: './node_modules/oxlint/configuration_schema.json',
    plugins: ['typescript', 'oxc'],
    categories: { correctness: 'error' },
    ignorePatterns: ignoredPaths(input),
    rules: {
      'typescript/no-floating-promises': 'error',
      'typescript/no-unnecessary-type-assertion': 'error',
      ...Object.fromEntries(rules.map((rule) => [rule, ['error', { max: RULE_LIMITS[rule] }]])),
    },
    overrides: [{ files: ['**/*.test.ts'], rules: { 'max-lines-per-function': 'off', 'max-lines': 'off' } }],
  };
  return formatJson(config);
}

export const oxlint: Integration = {
  id: 'oxlint',
  label: 'oxlint — type-aware linting',

  plan(input) {
    const rules = input.answers.oxlint?.rules ?? ALL_CLEAN_CODE_RULES;
    return [
      { kind: 'installDeps', dev: ['oxlint', 'oxlint-tsgolint'] },
      { kind: 'writeFile', path: '.oxlintrc.json', contents: oxlintConfig(rules, input), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { lint: 'oxlint --type-aware .' } } },
    ];
  },
};
