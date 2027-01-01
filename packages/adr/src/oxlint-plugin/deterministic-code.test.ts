import { describe, expect, it } from 'vitest';

import { linesAt, projectLinter } from './lint-project.testing.ts';

const lintProject = projectLinter(import.meta.dirname);
const CLOCK = `export const now = () => Date.${'now'}();\n`;
const GAP = `it.${'fails'}('x', () => {});\n`;

const PASSING = {
  'year.pure.ts': 'export const year = (at: Date): number => at.getUTCFullYear() + Math.max(0, 1);\n',
  'paths.pure.ts':
    "import { join, relative } from 'node:path';\nexport const here = (root: string) => join(relative(root, 'a'));\n",
  'clock.impure.ts': CLOCK,
  'fixed-clock.test.ts': "const clock = () => new Date('2026-01-01');\n",
  'comment-line.test.ts': `// Date.${'now'}()\nexport {};\n`,
  'wanted.acceptance.test.ts': GAP,
  'text.pure.ts': "export const label = 'Date.now()';\nexport const help = `\n  new Date()\n`;\n",
  'text.test.ts': "expect(parse('Math.random()')).toBe(expected);\nexpect(parse(`vi.mock()`)).toBe(expected);\n",
  'text.pure.tsx': 'export const Help = () => <p title="process.env">Date.now() reads the clock</p>;\n',
};

const AMBIENT = [
  `const r = Math.${'random'}();`,
  `const t = Date.${'now'}();`,
  `const t = new ${'Date'}();`,
  'const t = new Date(...parts);',
  'const h = at.getHours();',
  'const s = n.toLocaleString();',
  'const e = process.env.X;',
  'const m = Math["random"];',
  'const M = Math;',
  "import { resolve } from 'node:path';",
  "import { join, resolve as toAbsolute } from 'path';",
  "const a = path.resolve('x');",
  "const a = posix.resolve('x');",
  'const d = Reflect.construct(D, []);',
  `const t = \`at \${Date.${'now'}()}\`;`,
  `const s = '\u{1f389}'; const t = Date.${'now'}();`,
];

const UNSTABLE = [
  `vi.${'mock'}('./x');`,
  `vi.${'spyOn'}(console, "log");`,
  `vi.${'stubEnv'}('A', 'b');`,
  `expect(x).to${'MatchSnapshot'}();`,
  `it.${'skip'}('x', () => {});`,
  `describe.${'only'}('x', () => {});`,
  `const now = Date.${'now'}();`,
  `const now = new ${'Date'}();`,
  `const seed = Math.${'random'}();`,
  `${'jest'}.fn();`,
  `it.${'fails'}('x', () => {});`,
  `test.${'concurrent'}.${'fails'}('x', () => {});`,
  `it.${'fails'}.each([1])('x', () => {});`,
];

const REFUSED = [
  ...AMBIENT.map((source, index) => [source, `ambient-${index}.pure.ts`, 'pure-no-ambient-reads'] as const),
  ...UNSTABLE.map((source, index) => [source, `unstable-${index}.test.ts`, 'test-determinism'] as const),
];

const answer = lintProject({
  rules: ['pure-no-ambient-reads', 'test-determinism'],
  files: {
    ...PASSING,
    ...Object.fromEntries(REFUSED.map(([source, path]) => [path, `${source}\n`])),
    'many-lines.pure.ts': "export const a = 1;\nimport {\n  resolve,\n} from 'node:path';\n",
  },
});

describe('success cases', () => {
  it.each(Object.keys(PASSING))('passes %s', (path) => {
    // ARRANGE
    const expected: number[] = [];
    // ACT
    const lines = linesAt(answer, path);
    // ASSERT
    expect(lines).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each(REFUSED)('refuses %s in %s', (_source, path, rule) => {
    // ARRANGE
    const expected = [rule];
    // ACT
    const rules = answer.findings.filter((finding) => finding.path === path).map((finding) => finding.rule);
    // ASSERT
    expect(rules).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('reports the first line of an import that spans lines', () => {
    // ARRANGE
    const path = 'many-lines.pure.ts';
    // ACT
    const lines = linesAt(answer, path);
    // ASSERT
    expect(lines).toEqual([2]);
  });
});
