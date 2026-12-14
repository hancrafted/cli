import { describe, expect, it } from 'vitest';
import { caseFailures, graderName, shapeFailures, unreadExamples } from './grader-shape.pure.ts';

const GRADER = 'asks-workflow';
const wellFormedTest = (cases: string): string =>
  `describe('success cases', () => {\n  describe('${GRADER}', () => {\n${cases}  });\n});\n`;

describe('success cases', () => {
  it('accepts a code grader folder with its entry, grade.test.ts and an example', () => {
    // ARRANGE
    const files = [
      'code/asks-workflow/grade.ts',
      'code/asks-workflow/grade.test.ts',
      'code/asks-workflow/examples/a.md',
    ];

    // ACT
    const failures = shapeFailures(files);

    // ASSERT
    expect(failures).toEqual([]);
  });

  it('accepts an LLM-judge folder with rubric.md, its fast rubric.test.ts, its rubric.live.test.ts and an example', () => {
    // ARRANGE
    const files = [
      'llm-judge/asks-update/rubric.md',
      'llm-judge/asks-update/rubric.test.ts',
      'llm-judge/asks-update/rubric.live.test.ts',
      'llm-judge/asks-update/examples/a.md',
    ];

    // ACT
    const failures = shapeFailures(files);

    // ASSERT
    expect(failures).toEqual([]);
  });

  it('accepts a human folder with instructions.md, instructions.test.ts and an example', () => {
    // ARRANGE
    const files = [
      'human/reads-clearly/instructions.md',
      'human/reads-clearly/instructions.test.ts',
      'human/reads-clearly/examples/a.md',
    ];

    // ACT
    const failures = shapeFailures(files);

    // ASSERT
    expect(failures).toEqual([]);
  });

  it('accepts a grader test with a describe named for it inside a case block, with cases that open passes when and fails when', () => {
    // ARRANGE
    const source = wellFormedTest("  it('passes when it asks', () => {});\n  it('fails when it skips', () => {});\n");

    // ACT
    const failures = caseFailures(GRADER, source);

    // ASSERT
    expect(failures).toEqual([]);
  });

  it('counts an example as read when a test names it as a whole quoted string', () => {
    // ARRANGE
    const files = ['grade.ts', 'examples/a.md', 'examples/b.md'];
    const source = "example('a.md');\nreadFileSync('examples/b.md')";

    // ACT
    const failures = unreadExamples(GRADER, files, source);

    // ASSERT
    expect(failures).toEqual([]);
  });

  it('names a grader in a folder by its folder, from a graders-relative path or a file:// value', () => {
    // ARRANGE
    const files = ['graders/code/asks-workflow/grade.ts', 'file://graders/llm-judge/asks-update/rubric.md'];
    const expected = ['asks-workflow', 'asks-update'];

    // ACT
    const names = files.map(graderName);

    // ASSERT
    expect(names).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('flags a grader file outside a grader folder', () => {
    // ARRANGE
    const files = ['code/asks-workflow.ts', 'llm-judge/is-calm.md'];
    const expected = [
      'code/asks-workflow.ts sits outside a grader folder',
      'llm-judge/is-calm.md sits outside a grader folder',
    ];

    // ACT
    const failures = shapeFailures(files);

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('flags a code grader folder without its entry, its test or an example, and a file that is none of them', () => {
    // ARRANGE
    const files = ['code/asks-workflow/helper.ts'];
    const expected = [
      'code/asks-workflow: no grade.ts',
      'code/asks-workflow: no grade.test.ts',
      'code/asks-workflow: no examples/',
      'code/asks-workflow: helper.ts is not its entry, grade.test.ts or an example',
    ];

    // ACT
    const failures = shapeFailures(files);

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('asks an LLM-judge folder for rubric.md, rubric.test.ts and rubric.live.test.ts, and a human folder for instructions.md and instructions.test.ts', () => {
    // ARRANGE
    const files = ['llm-judge/asks-update/examples/a.md', 'human/reads-clearly/examples/a.md'];
    const expected = [
      'llm-judge/asks-update: no rubric.md',
      'llm-judge/asks-update: no rubric.test.ts',
      'llm-judge/asks-update: no rubric.live.test.ts',
      'human/reads-clearly: no instructions.md',
      'human/reads-clearly: no instructions.test.ts',
    ];

    // ACT
    const failures = shapeFailures(files);

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('flags a test of another kind in a grader folder', () => {
    // ARRANGE
    const files = [
      'llm-judge/asks-update/rubric.md',
      'llm-judge/asks-update/rubric.test.ts',
      'llm-judge/asks-update/rubric.live.test.ts',
      'llm-judge/asks-update/grade.test.ts',
      'llm-judge/asks-update/examples/a.md',
    ];
    const expected = [
      'llm-judge/asks-update: grade.test.ts is not its entry, rubric.test.ts, rubric.live.test.ts or an example',
    ];

    // ACT
    const failures = shapeFailures(files);

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('flags a grader name that holds a not- or a no- word', () => {
    // ARRANGE
    const names = ['does-not-carry-domain-note-over', 'asks-no-profile-questions'];
    const files = names.flatMap((name) => [
      `human/${name}/instructions.md`,
      `human/${name}/instructions.test.ts`,
      `human/${name}/examples/a.md`,
    ]);

    // ACT
    const failures = shapeFailures(files);

    // ASSERT
    expect(failures).toEqual(
      names.map((name) => expect.stringContaining(`${name}: the name holds a not- or no- word`)),
    );
  });

  it('flags a grader test without a describe named for the grader inside a case block, or with a case that opens otherwise', () => {
    // ARRANGE
    const source =
      "describe('success cases', () => {\n  it('passes when it asks', () => {});\n  it('reads the heading', () => {});\n});";
    const expected = [
      'asks-workflow: no describe named asks-workflow inside a success, failure or edge cases block',
      'asks-workflow: case "reads the heading" opens with neither "passes when" nor "fails when"',
      'asks-workflow: no case opens with "fails when"',
    ];

    // ACT
    const failures = caseFailures(GRADER, source);

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('flags a grader describe that wraps the case blocks instead of sitting inside one', () => {
    // ARRANGE
    const source = `describe('${GRADER}', () => {\n  describe('success cases', () => {\n    it('passes when it asks', () => {});\n    it('fails when it skips', () => {});\n  });\n});\n`;
    const expected = ['asks-workflow: no describe named asks-workflow inside a success, failure or edge cases block'];

    // ACT
    const failures = caseFailures(GRADER, source);

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('flags a case written with .each whose title opens otherwise', () => {
    // ARRANGE
    const source = wellFormedTest(
      "  it('passes when it asks', () => {});\n  it.each([['a.md'], ['b.md']])('reads %s', () => {});\n  test.each`\n  x\n`('fails when %s', () => {});\n",
    );
    const expected = ['asks-workflow: case "reads %s" opens with neither "passes when" nor "fails when"'];

    // ACT
    const failures = caseFailures(GRADER, source);

    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('flags an example no grader test reads', () => {
    // ARRANGE
    const files = ['grade.ts', 'examples/read.md', 'examples/unread.md'];
    const source = "example('read.md')";

    // ACT
    const failures = unreadExamples(GRADER, files, source);

    // ASSERT
    expect(failures).toEqual(['asks-workflow: no test reads examples/unread.md']);
  });
});

describe('edge cases', () => {
  it('does not count an example as read when only a longer name holds it', () => {
    // ARRANGE
    const files = ['grade.ts', 'examples/a.md', 'examples/aa.md'];
    const source = "example('aa.md')";

    // ACT
    const failures = unreadExamples(GRADER, files, source);

    // ASSERT
    expect(failures).toEqual(['asks-workflow: no test reads examples/a.md']);
  });

  it('names a loose grader file, a shared one or a lib file by its stem', () => {
    // ARRANGE
    const files = [
      'file://graders/code/replies-in-german.ts',
      'file://../../harness/graders/code/ends-with-line-containing.ts',
      'graders/lib/round.pure.ts',
    ];
    const expected = ['replies-in-german', 'ends-with-line-containing', 'round.pure'];

    // ACT
    const names = files.map(graderName);

    // ASSERT
    expect(names).toEqual(expected);
  });

  it('reads an empty grader tree as no failures', () => {
    // ARRANGE
    const nothing: string[] = [];

    // ACT
    const failures = shapeFailures(nothing);

    // ASSERT
    expect(failures).toEqual([]);
  });
});
