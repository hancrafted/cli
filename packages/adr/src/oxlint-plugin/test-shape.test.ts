import { describe, expect, it } from 'vitest';

import { projectLinter, messagesAt } from './lint-project.testing.ts';

const lintProject = projectLinter(import.meta.dirname);
const MARKED = "  it('x', () => {\n    // ARRANGE\n    // ACT\n    // ASSERT\n  });\n";
const suite = (...names: string[]): string =>
  names.map((name) => `describe('${name}', () => {\n${MARKED}});\n`).join('');
const withBody = (body: string): string =>
  `describe('success cases', () => {\n  it('x', () => {\n${body}  });\n});\n${suite('failure cases', 'edge cases')}`;

const PASSING = {
  'whole.test.ts': suite('success cases', 'failure cases', 'edge cases'),
  'whole.acceptance.test.ts': suite('success cases', 'failure cases', 'edge cases'),
  'shared.test.ts': suite('success cases'),
  'shared.slow.test.ts': suite('failure cases', 'edge cases'),
  'shared.live.test.ts': suite('success cases'),
  'built.test.ts': suite('success cases', 'failure cases', 'edge cases'),
  'built.build.test.ts': suite('success cases'),
  'not-a-test.ts': suite('anything'),
  'indented.test.ts': suite('success cases', 'failure cases', 'edge cases').replaceAll(/^/gm, '  '),
  'beside-indented.test.ts': suite('success cases'),
  'beside-indented.slow.test.ts': suite('failure cases', 'edge cases').replaceAll(/^/gm, '  '),
  'test-in-a-template.test.ts': `${suite('success cases', 'failure cases', 'edge cases')}const source = \`
describe('another', () => {
  test('example', () => {});
});
\`;
`,
};

const ONLY = "no top-level describe 'failure cases', 'edge cases'";
const REFUSED: readonly (readonly [string, string, string])[] = [
  ['missing.test.ts', suite('success cases', 'edge cases'), "no top-level describe 'failure cases'"],
  ['fourth.test.ts', suite('success cases', 'failure cases', 'edge cases', 'more'), "'more' is not one of"],
  ['repeated.test.ts', suite('success cases', 'success cases', 'failure cases', 'edge cases'), 'is a repeat'],
  ['leans-on-live.test.ts', suite('success cases'), ONLY],
  ['leans-on-live.live.test.ts', suite('failure cases', 'edge cases'), ''],
  ['leans-on-build.test.ts', suite('success cases'), ONLY],
  ['leans-on-build.build.test.ts', suite('failure cases', 'edge cases'), ''],
  ['leans-on-fast.test.ts', suite('success cases', 'failure cases', 'edge cases'), ''],
  ['leans-on-fast.acceptance.test.ts', suite('success cases'), ONLY],
  [
    'wrapped.test.ts',
    `export const all = () => {\n${suite('success cases', 'failure cases', 'edge cases')}};\n`,
    'no top-level',
  ],
  ['leans-on-nested.test.ts', suite('success cases'), ONLY],
  [
    'leans-on-nested.slow.test.ts',
    `describe('success cases', () => {\n${suite('failure cases', 'edge cases').replaceAll(/^(?=d)/gm, '  ')}});\n`,
    'no top-level',
  ],
  ['leans-on-test-data.test.ts', suite('success cases'), ONLY],
  ['leans-on-test-data.slow.test.ts', suite('failure cases', 'edge cases'), ''],
  ['no-markers.test.ts', withBody('    expect(1).toBe(1);\n'), 'has no ARRANGE, ACT or ASSERT markers'],
  ['wrong-order.test.ts', withBody('    // ACT\n    // ARRANGE\n'), 'carries ACT, ARRANGE'],
  ['combined.test.ts', withBody('    // ARRANGE / ACT\n'), "'// ARRANGE / ACT' must be exactly one"],
  ['lower-case.test.ts', withBody('    // arrange\n'), "'// arrange' must be exactly one"],
];

const answer = lintProject({
  rules: ['suite-three-blocks', 'test-body-aaa'],
  settings: { governedFiles: ['*.ts', 'data/**'], testDataFiles: ['data/**', 'leans-on-test-data.slow.test.ts'] },
  files: {
    ...PASSING,
    ...Object.fromEntries(REFUSED.map(([path, source]) => [path, source])),
    'data/broken.test.ts': suite('anything'),
  },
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
  it.each(REFUSED.filter(([, , expected]) => expected !== ''))('refuses %s', (path, _source, expected) => {
    // ARRANGE
    const tag = '(HTEST-002 [';
    // ACT
    const message = messagesAt(answer, path);
    // ASSERT
    expect(message).toContain(expected);
    expect(message).toContain(tag);
  });
});

describe('edge cases', () => {
  it('counts no block of a sibling that is not governed', () => {
    // ARRANGE
    const files = { 'a.test.ts': suite('success cases'), 'a.slow.test.ts': suite('failure cases', 'edge cases') };
    const settings = { governedFiles: ['a.test.ts'] };
    // ACT
    const ungoverned = lintProject({ rules: ['suite-three-blocks'], files, settings });
    // ASSERT
    expect(messagesAt(ungoverned, 'a.test.ts')).toContain(ONLY);
  });

  it('leaves a test file alone that is test data', () => {
    // ARRANGE
    const path = 'data/broken.test.ts';
    // ACT
    const message = messagesAt(answer, path);
    // ASSERT
    expect(message).toBe('');
  });
});
