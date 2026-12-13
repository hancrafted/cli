import { describe, expect, it } from 'vitest';
import { rowsFromOutput } from './results-reader.pure.ts';

const NOT_GRADED = 'not-graded';
const savedRow = (overrides: Record<string, unknown> = {}) => ({
  provider: { id: 'agent:fake', label: 'fake-sonnet' },
  prompt: { raw: 'the prompt' },
  vars: { message: 'm' },
  success: true,
  testCase: { description: 'CAL01 · a case', metadata: { id: 'CAL01' } },
  response: { output: 'answer', metadata: { files: {} } },
  traceId: 'trace-1',
  gradingResult: {
    componentResults: [
      { pass: true, assertion: { type: 'javascript', value: 'file://g.ts', weight: 0 } },
      { pass: true, metadata: { outcome: NOT_GRADED }, assertion: { type: 'llm-rubric', metric: 'is-calm' } },
    ],
  },
  ...overrides,
});
const output = (...rows: unknown[]) => ({ results: { results: rows } });

describe('success cases', () => {
  it('reads one row with its provider label, case ID, prompt, output and graders', () => {
    // ARRANGE
    const expected = {
      provider: 'fake-sonnet',
      caseId: 'CAL01',
      description: 'CAL01 · a case',
      prompt: 'the prompt',
      success: true,
      output: 'answer',
      traceId: 'trace-1',
    };

    // ACT
    const [row] = rowsFromOutput(output(savedRow()));

    // ASSERT
    expect(row).toMatchObject(expected);
  });

  it('reads a grader weight, a metric and a not-graded outcome', () => {
    // ARRANGE
    const expected = [
      { assertion: { type: 'javascript', value: 'file://g.ts', weight: 0 }, pass: true, notGraded: false },
      { assertion: { type: 'llm-rubric', metric: 'is-calm' }, pass: true, notGraded: true },
    ];

    // ACT
    const [row] = rowsFromOutput(output(savedRow()));

    // ASSERT
    expect(row?.graders).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('refuses a file that is not promptfoo output', () => {
    // ARRANGE
    const notPromptfoo = { nope: true };

    // ACT
    const read = () => rowsFromOutput(notPromptfoo);

    // ASSERT
    expect(read).toThrow(/promptfoo/);
  });

  it('carries the stored error of a row whose run failed', () => {
    // ARRANGE
    const failure = 'run failed: exit 1';

    // ACT
    const [row] = rowsFromOutput(output(savedRow({ error: failure, success: false })));

    // ASSERT
    expect(row).toMatchObject({ error: failure, success: false });
  });
});

describe('edge cases', () => {
  it('falls back to the provider id for a row without a label', () => {
    // ARRANGE
    const unlabeled = savedRow({ provider: { id: 'agent:copilot' } });

    // ACT
    const [row] = rowsFromOutput(output(unlabeled));

    // ASSERT
    expect(row?.provider).toBe('agent:copilot');
  });

  it('leaves the case ID and the description out for a row stored without a test case', () => {
    // ARRANGE
    const bare = savedRow({ testCase: undefined });

    // ACT
    const [row] = rowsFromOutput(output(bare));

    // ASSERT
    expect(row).not.toHaveProperty('caseId');
    expect(row).not.toHaveProperty('description');
  });

  it('keeps the test case vars when the row carries none', () => {
    // ARRANGE
    const vars = { message: 'from the test case' };
    const stored = savedRow({ vars: undefined, testCase: { description: 'd', vars } });

    // ACT
    const [row] = rowsFromOutput(output(stored));

    // ASSERT
    expect(row?.vars).toEqual(vars);
  });
});
