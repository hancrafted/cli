/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext, type Reported } from '../rule-context.testing';
import ruleSet from './EVL-004-grader-contracts.rules';

const folders = ruleSet.rules['grader-folders'];
const examples = ruleSet.rules['grader-examples'];
const references = ruleSet.rules['grader-references'];
const filesOf = (violations: Reported[]): string[] => violations.map((violation) => violation.file ?? '').sort();
const FOLDERS_TAG = '(EVL-004 [grader-folders])';
const EXAMPLES_TAG = '(EVL-004 [grader-examples])';
const REFERENCES_TAG = '(EVL-004 [grader-references])';
const SKILL = 'packages/evals/evals/skills/echo/';
const SHARED = 'packages/evals/evals/harness/graders/';
const SMOKE = 'packages/evals/evals/harness/smoke/';
const CODE = `${SKILL}graders/code/saw-note/`;

const codeTest = (name: string, body = "'examples/saw.md', 'missed.md', `edge.md`"): string =>
  [
    "describe('success cases', () => {",
    `  describe('${name}', () => {`,
    "    it('passes when the note is named', () => {});",
    "    it.each([['a', 1]])('fails when %s is missing', () => {});",
    `    const files = [${body}];`,
    '  });',
    '});',
  ].join('\n');

const codeGrader = (folder: string, name: string): Record<string, string> => ({
  [`${folder}grade.ts`]: 'export default () => ({ pass: true });',
  [`${folder}grade.test.ts`]: codeTest(name),
  [`${folder}examples/saw.md`]: 'saw',
  [`${folder}examples/missed.md`]: 'missed',
  [`${folder}examples/edge.md`]: 'edge',
});

const wellFormed = (): Record<string, string> => ({
  ...codeGrader(CODE, 'saw-note'),
  ...codeGrader(`${SHARED}code/ends-with-line/`, 'ends-with-line'),
  [`${SKILL}graders/llm-judge/flags-scope/rubric.md`]: 'rubric',
  [`${SKILL}graders/llm-judge/flags-scope/rubric.test.ts`]: 'test',
  [`${SKILL}graders/llm-judge/flags-scope/rubric.live.test.ts`]: 'test',
  [`${SKILL}graders/llm-judge/flags-scope/examples/.clean.md`]: 'clean',
  [`${SKILL}graders/human/asks-clearly/instructions.md`]: 'rate',
  [`${SKILL}graders/human/asks-clearly/instructions.test.ts`]: 'test',
  [`${SKILL}graders/human/asks-clearly/examples/a.md`]: 'a',
  [`${SKILL}graders/lib/round.pure.ts`]: 'export {};',
  [`${SHARED}grader.types.ts`]: 'export {};',
  [`${SHARED}verdict.pure.ts`]: 'export {};',
  [`${SHARED}verdict.pure.test.ts`]: 'test',
});

const suite = (assert: unknown[], vars: Record<string, unknown> = {}): string =>
  JSON.stringify([{ description: 'ECHO01 · a case', vars, assert }]);

describe('success cases', () => {
  it('passes code, llm-judge and human graders in their folders, with lib helpers and the shared contract', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext(wellFormed());
    // ACT
    await folders.check(ctx);
    await examples.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes file references and a rubric that resolve in the eval or the shared graders', async () => {
    // ARRANGE
    const assert = [
      { type: 'javascript', value: 'file://graders/code/saw-note/grade.ts' },
      {
        type: 'assert-set',
        assert: [{ type: 'javascript', value: 'file://../../harness/graders/code/ends-with-line/grade.ts' }],
      },
      { type: 'contains', value: 'file is plain text' },
    ];
    const rubric = { rubric: 'file://graders/llm-judge/flags-scope/rubric.md' };
    const { ctx, violations } = fakeRuleContext({
      ...wellFormed(),
      [`${SKILL}cases/echo/echo.json`]: suite(assert, rubric),
      [`${SMOKE}cases/smoke/smoke.json`]: suite([{ type: 'javascript', value: 'file://../graders/verdict.pure.ts' }]),
    });
    // ACT
    await references.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a loose grader, an unknown kind and folders that miss their entry, tests or examples', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...wellFormed(),
      [`${SKILL}graders/code/grade.ts`]: 'loose',
      [`${SKILL}graders/regex/a/grade.ts`]: 'x',
      [`${SKILL}graders/code/bare/grade.ts`]: 'x',
      [`${SKILL}graders/llm-judge/judge/rubric.md`]: 'x',
      [`${SKILL}graders/llm-judge/judge/rubric.test.ts`]: 'x',
      [`${SKILL}graders/llm-judge/judge/examples/a.md`]: 'a',
    });
    const expected = [
      `${SKILL}graders/code/grade.ts`,
      `${SKILL}graders/regex/`,
      `${SKILL}graders/code/bare/`,
      `${SKILL}graders/code/bare/`,
      `${SKILL}graders/llm-judge/judge/`,
    ].sort();
    // ACT
    await folders.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(expected);
    expect(violations[0]?.message).toContain(FOLDERS_TAG);
  });

  it('fails a loose local grader file, a non-TypeScript helper and an extra file in the shared root', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...wellFormed(),
      [`${SKILL}graders/foo.ts`]: 'x',
      [`${SMOKE}graders/grader.types.ts`]: 'x',
      [`${SKILL}graders/lib/wrong.md`]: 'x',
      [`${SHARED}helpers.ts`]: 'x',
    });
    const expected = [
      `${SKILL}graders/foo.ts`,
      `${SMOKE}graders/grader.types.ts`,
      `${SKILL}graders/lib/wrong.md`,
      `${SHARED}helpers.ts`,
    ].sort();
    // ACT
    await folders.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(expected);
  });

  it.each(['does-not-ask', 'no-note', 'fresh', 'stale', 'salt', 'recorded', 'Saw-Note', 'saw_note'])(
    'fails a grader named %s',
    async (name) => {
      // ARRANGE
      const folder = `${SHARED}code/${name}/`;
      const { ctx, violations } = fakeRuleContext(codeGrader(folder, name));
      const expected = [folder];
      // ACT
      await folders.check(ctx);
      // ASSERT
      expect(filesOf(violations)).toEqual(expected);
    },
  );

  it('fails a code grader test without its describe, with an unopened title, one opening only and an unread example', async () => {
    // ARRANGE
    const source = [
      "describe('success cases', () => {",
      "  it('passes when the note is named', () => {});",
      "  it('checks the edge', () => {});",
      "  const files = ['saw.md', 'mis' + 'sed.md'];",
      '});',
    ].join('\n');
    const { ctx, violations } = fakeRuleContext({ ...codeGrader(CODE, 'saw-note'), [`${CODE}grade.test.ts`]: source });
    const expectedCount = 5;
    // ACT
    await examples.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(expectedCount);
    expect(violations.every((violation) => violation.message.includes(EXAMPLES_TAG))).toBe(true);
  });

  it('fails a missing grader, another skill grader, an escaping path and a rubric without file://', async () => {
    // ARRANGE
    const assert = [
      { type: 'javascript', value: 'file://graders/code/gone/grade.ts' },
      { type: 'javascript', value: 'file://../other/graders/code/x/grade.ts' },
      { type: 'javascript', value: 'file://../../../../../../outside.ts' },
    ];
    const file = `${SKILL}cases/echo/echo.json`;
    const { ctx, violations } = fakeRuleContext({
      ...wellFormed(),
      'packages/evals/evals/skills/other/graders/code/x/grade.ts': 'x',
      [file]: suite(assert, { rubric: 'graders/llm-judge/flags-scope/rubric.md' }),
    });
    const expected = [file, file, file, file];
    // ACT
    await references.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(expected);
    expect(violations[0]?.message).toContain(REFERENCES_TAG);
  });
});

describe('edge cases', () => {
  it('fails a hidden file beside a grader entry and passes a hidden example', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ ...wellFormed(), [`${CODE}.notes.md`]: 'x' });
    const expected = [CODE];
    // ACT
    await folders.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(expected);
  });

  it('accepts example names with or without examples/ in single, double or backtick quotes, never a fragment', async () => {
    // ARRANGE
    const body = '"examples/saw.md", \'missed.md\', `examples/edge` + `.md`';
    const { ctx, violations } = fakeRuleContext({
      ...codeGrader(CODE, 'saw-note'),
      [`${CODE}grade.test.ts`]: codeTest('saw-note', body),
    });
    const expected = [`${CODE}grade.test.ts`];
    // ACT
    await examples.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(expected);
  });

  it('checks the smoke suite and a root-level eval, and reads a grader inside a fixture as fixture data', async () => {
    // ARRANGE
    const smoke = 'evals/harness/smoke/graders/code/saw/';
    const { ctx, violations } = fakeRuleContext({
      [`${smoke}grade.ts`]: 'x',
      'evals/skills/a/graders/code/grade.ts': 'loose',
      'evals/skills/a/fixtures/copy/graders/code/grade.ts': 'fixture',
      'evals/skills/a/cases/a/a.json': suite([
        { type: 'javascript', value: 'file://fixtures/copy/graders/code/grade.ts' },
      ]),
    });
    const expected = [smoke, smoke, 'evals/skills/a/graders/code/grade.ts'].sort();
    // ACT
    await folders.check(ctx);
    await references.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(expected);
  });

  it('checks the graders of a suite in any folder and the shared ones in evals/shared/', async () => {
    // ARRANGE
    const own = 'suites/shop/graders/code/saw-note/';
    const shared = 'evals/shared/graders/';
    const { ctx, violations } = fakeRuleContext({
      'suites/shop/promptfooconfig.yaml': 'tests: []',
      ...codeGrader(own, 'saw-note'),
      [`${own}grade.test.ts`]: codeTest('another-name'),
      [`${own}notes.md`]: 'x',
      [`${shared}verdict.pure.ts`]: 'export {};',
      [`${shared}helpers.ts`]: 'x',
      'acceptance/a/suite/promptfooconfig.yaml': 'tests: []',
      'acceptance/a/suite/graders/helpers.ts': 'x',
      'acceptance/a/evals/shared/graders/helpers.ts': 'x',
    });
    // ACT
    await folders.check(ctx);
    await examples.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual([own, `${own}grade.test.ts`, `${shared}helpers.ts`].sort());
  });

  it('accepts a grader in the graders/ of any shared folder, and none of another suite or outside graders/', async () => {
    // ARRANGE
    const readable = ['../../evals/shared/graders/code/a/grade.ts', '../../kit/graders/code/a/grade.ts'];
    const refused = ['../other/graders/code/a/grade.ts', '../../kit/lib/a.ts'];
    const targets = [
      'evals/shared/graders/code/a/grade.ts',
      'kit/graders/code/a/grade.ts',
      'suites/other/graders/code/a/grade.ts',
      'kit/lib/a.ts',
    ];
    const assert = [...readable, ...refused].map((path) => ({ type: 'javascript', value: `file://${path}` }));
    const { ctx, violations } = fakeRuleContext({
      ...Object.fromEntries(targets.map((path) => [path, 'x'])),
      'suites/other/promptfooconfig.yaml': 'tests: []',
      'suites/shop/promptfooconfig.yaml': 'tests: []',
      'suites/shop/cases/echo/echo.json': suite(assert),
    });
    // ACT
    await references.check(ctx);
    // ASSERT
    const named = violations.map(({ message }) => refused.find((path) => message.includes(path)));
    expect(named).toEqual(refused);
  });
});
