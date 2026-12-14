import { formatJson } from '../plan/json-format.pure.ts';
import type { Integration, JsonObject } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { ARCHGATE_ADR_DOCS, ARCHGATE_TS, ignoredPaths } from './ignores.pure.ts';

export const oxfmt: Integration = {
  id: 'oxfmt',
  label: 'oxfmt — formatting with import sorting',

  plan(input) {
    const config: JsonObject = {
      $schema: './node_modules/oxfmt/configuration_schema.json',
      printWidth: 120,
      singleQuote: true,
      sortImports: {},
      sortPackageJson: false,
      ignorePatterns: [...ignoredPaths(input, ARCHGATE_TS), ...(has(input, 'archgate') ? [ARCHGATE_ADR_DOCS] : [])],
    };
    return [
      { kind: 'installDeps', dev: ['oxfmt'] },
      { kind: 'writeFile', path: '.oxfmtrc.json', contents: formatJson(config), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { format: 'oxfmt .', 'format:check': 'oxfmt --check .' } } },
    ];
  },
};
