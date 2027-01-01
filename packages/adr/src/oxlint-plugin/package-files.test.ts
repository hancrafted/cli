import { describe, expect, it } from 'vitest';

import { projectLinter, messagesAt } from './lint-project.testing.ts';

const lintProject = projectLinter(import.meta.dirname);
const EMPTY = 'export {};\n';
const LAYOUT = 'hmod-source-layout';
const NAMES = 'hmod-file-names';
const TYPES = 'hmod-types-placement';
const SETTINGS = { packageFolders: ['./packages/verify/src/', 'packages/markdown/src/packages/*'] };

const PASSING = {
  'packages/verify/src/index.ts': "export type { Plan } from './plan/plan.types.ts';\ninterface Local { a: 1 }\n",
  'packages/verify/src/main.mjs': EMPTY,
  'packages/verify/src/plan/plans.pure.ts': EMPTY,
  'packages/verify/src/plan/plan.types.ts':
    "import type { Money } from './money.types.ts';\nexport interface Plan { total: Money }\ntype Id = string;\nexport type { Id };\n",
  'packages/verify/src/plan/plans.test.ts': 'export interface Fixture { a: 1 }\n',
  'packages/verify/src/plan/plans.slow.test.ts': EMPTY,
  'packages/verify/src/plan/plans.build.test.ts': EMPTY,
  'packages/verify/src/plan/plans.acceptance.test.ts': EMPTY,
  'packages/verify/src/plan/plans.live.test.ts': EMPTY,
  'packages/verify/src/plan/memory-store.testing.ts': EMPTY,
  'packages/verify/src/plan/table.generated.ts': EMPTY,
  'packages/markdown/src/packages/foundation/lib/read.impure.ts': EMPTY,
  'packages/verify/src/plan/reexported.types.ts':
    "import type { Money } from './money.types.ts';\nexport { type Money };\nexport type { Run } from './run.impure.ts';\nexport type * from './run.impure.ts';\nexport { Color } from './color.types.ts';\nexport * from './color.types.js';\nexport { type Z } from 'zod';\nexport { type A, type B } from './run.impure.ts';\n",
  'packages/verify/src/plan/type-only-require.types.ts':
    "import type fs = require('node:fs');\nexport type Fs = typeof fs;\n",
  'scripts/helpers.ts': 'export interface Options { a: 1 }\n',
};

const REFUSED: readonly (readonly [string, string, string])[] = [
  ['packages/ghost/src/index.ts', LAYOUT, EMPTY],
  ['packages/markdown/src/index.ts', LAYOUT, EMPTY],
  ['packages/markdown/src/packages/stray.ts', LAYOUT, EMPTY],
  ['packages/markdown/src/packages/FileFormat/index.ts', LAYOUT, EMPTY],
  ['packages/verify/src/index.pure.ts', NAMES, EMPTY],
  ['packages/verify/src/PlanStore.ts', NAMES, EMPTY],
  ['packages/verify/src/plan/plans.ts', NAMES, EMPTY],
  ['packages/verify/src/plan/plans.pure.types.ts', NAMES, EMPTY],
  ['packages/verify/src/plan/utils.pure.ts', NAMES, EMPTY],
  ['packages/verify/src/helpers/plans.pure.ts', NAMES, EMPTY],
  ['packages/markdown/src/packages/common.ts', NAMES, EMPTY],
  ['packages/verify/src/types/exported.pure.ts', TYPES, 'export interface Plan { a: 1 }\n'],
  ['packages/verify/src/types/alias.pure.ts', TYPES, 'export type Plan = number;\n'],
  ['packages/verify/src/types/enumeration.pure.ts', TYPES, 'export enum Plan { A }\n'],
  ['packages/verify/src/types/by-default.pure.ts', TYPES, 'export default interface Plan { a: 1 }\n'],
  ['packages/verify/src/types/named-default.pure.ts', TYPES, 'interface Plan { a: 1 }\nexport default Plan;\n'],
  ['packages/verify/src/types/listed.pure.ts', TYPES, 'interface Plan { a: 1 }\nexport type { Plan };\n'],
  ['packages/verify/src/types/value.types.ts', TYPES, 'export const zero = 0;\n'],
  ['packages/verify/src/types/listed-value.types.ts', TYPES, 'const zero = 0;\nexport { zero };\n'],
  ['packages/verify/src/types/default-value.types.ts', TYPES, 'export default 0;\n'],
  ['packages/verify/src/types/class.types.ts', TYPES, 'export class Plan {}\n'],
  ['packages/verify/src/types/declared.types.ts', TYPES, 'export declare function run(): void;\n'],
  ['packages/verify/src/types/alias.types.ts', TYPES, "export import fs = require('node:fs');\n"],
  ['packages/verify/src/types/require.types.ts', TYPES, "import fs = require('node:fs');\n"],
  ['packages/verify/src/types/passed-on.types.ts', TYPES, "export { run } from './run.impure.ts';\n"],
  ['packages/verify/src/types/mixed.types.ts', TYPES, "export { type Run, run } from './run.impure.ts';\n"],
  ['packages/verify/src/types/nothing-passed-on.types.ts', TYPES, "export {} from './run.impure.ts';\n"],
  ['packages/verify/src/types/all-passed-on.types.ts', TYPES, "export * from './run.impure.ts';\n"],
  ['packages/verify/src/types/table.generated.ts', TYPES, 'export interface Plan { a: 1 }\n'],
  ['packages/ghost/src/table.generated.ts', LAYOUT, EMPTY],
  ['packages/verify/src/misc/plans.pure.ts', NAMES, EMPTY],
  ['packages/verify/src/types/import.types.ts', TYPES, "import { clock } from './clock.impure.ts';\n"],
];

const answer = lintProject({
  rules: [LAYOUT, NAMES, TYPES],
  settings: SETTINGS,
  files: { ...PASSING, ...Object.fromEntries(REFUSED.map(([path, , source]) => [path, source])) },
});

describe('success cases', () => {
  it.each(Object.keys(PASSING))('passes %s', (path) => {
    // ARRANGE
    const expected = '';
    // ACT
    const message = messagesAt(answer, path);
    // ASSERT
    expect(message).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(REFUSED)('refuses %s by %s', (path, rule) => {
    // ARRANGE
    const expected = [rule];
    // ACT
    const rules = answer.findings.filter((finding) => finding.path === path).map((finding) => finding.rule);
    // ASSERT
    expect(rules).toEqual(expect.arrayContaining(expected));
  });
});

describe('edge cases', () => {
  it('takes src/packages/* for the Package folders when no setting names them', () => {
    // ARRANGE
    const files = { 'src/packages/billing/index.ts': EMPTY, 'src/index.ts': EMPTY };
    // ACT
    const { findings } = lintProject({ rules: [LAYOUT], files });
    // ASSERT
    expect(findings.map(({ path }) => path)).toEqual(['src/index.ts']);
  });
});
