import type { Integration } from '../plan/plan.types.ts';
import { ALL_CLEAN_CODE_RULES, oxlintConfig } from './oxlint-template.pure.ts';

export const oxlint: Integration = {
  id: 'oxlint',
  label: 'oxlint — type-aware linting',

  plan(ctx) {
    const rules = ctx.answers.oxlint?.rules ?? ALL_CLEAN_CODE_RULES;
    return [
      { kind: 'installDeps', dev: ['oxlint', 'oxlint-tsgolint'] },
      { kind: 'writeFile', path: '.oxlintrc.json', contents: oxlintConfig(rules, ctx.selected), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { lint: 'oxlint --type-aware .' } } },
    ];
  },
};
