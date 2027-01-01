import { describe, expect, it } from 'vitest';

import { PROMPTFOO_FAILURE_ERROR, runFromOutput } from './results-reader.pure.ts';

const rowsFromOutput = (saved: unknown) => runFromOutput(saved).rows;

const NOT_GRADED = 'not-graded';
const GRADER_FAILURE = 1;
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

  it('resolves each grader to a name, one outcome and an informational flag', () => {
    // ARRANGE
    const expected = [
      { name: 'g', outcome: 'pass', informational: true },
      { name: 'is-calm', outcome: 'not-graded', informational: false },
    ];

    // ACT
    const [row] = rowsFromOutput(output(savedRow()));

    // ASSERT
    expect(row?.graders).toEqual(expected);
  });

  it('reads the prompt and the answer of a judge, and none for a grader that asked no judge', () => {
    // ARRANGE
    const prompt = '[{"role":"user","content":"grade this"}]';
    const judged = { pass: false, score: 0, reason: 'asks nothing', metadata: { renderedGradingPrompt: prompt } };
    const stored = savedRow({
      gradingResult: {
        componentResults: [
          { ...judged, assertion: { type: 'llm-rubric', metric: 'is-calm' } },
          { pass: true, reason: 'fine', assertion: { type: 'javascript', value: 'file://g.ts' } },
        ],
      },
    });

    // ACT
    const [row] = rowsFromOutput(output(stored));

    // ASSERT
    expect(row?.graders.map(({ judgement }) => judgement)).toEqual([
      { prompt, pass: false, score: 0, reason: 'asks nothing' },
      undefined,
    ]);
  });

  it('names an llm-rubric grader by the rubric its test case var points at, a file grader by its folder', () => {
    // ARRANGE
    const rubric = 'file:///checkout/evals/skills/refine/graders/llm-judge/asks-update/rubric.md';
    const stored = savedRow({
      testCase: { description: 'd', vars: { rubric } },
      gradingResult: {
        componentResults: [
          { pass: true, assertion: { type: 'llm-rubric', value: '{{ rubric }}' } },
          { pass: true, assertion: { type: 'javascript', value: 'file://graders/code/asks-workflow/grade.ts' } },
          { pass: true, assertion: { type: 'javascript', value: 'file://graders/lib/round.pure.ts' } },
          { pass: true, assertion: { type: 'javascript', value: 'file://../../harness/graders/code/shared.ts' } },
          { pass: true, assertion: { type: 'contains', value: 'x' } },
          { pass: true },
        ],
      },
    });
    const expected = ['asks-update', 'asks-workflow', 'round.pure', 'shared', 'contains', 'assertion'];

    // ACT
    const [row] = rowsFromOutput(output(stored));

    // ASSERT
    expect(row?.graders.map(({ name }) => name)).toEqual(expected);
  });

  it('reads the spans of the output beside its rows', () => {
    // ARRANGE
    const traces = [{ traceId: 't', spans: [{ spanId: 's', name: 'n' }] }];

    // ACT
    const { spans } = runFromOutput({ ...output(savedRow()), traces });

    // ASSERT
    expect(spans).toEqual([expect.objectContaining({ traceId: 't', spanId: 's', name: 'n' })]);
  });
});

describe('failure cases', () => {
  it('reads the rows of an output whose traces are malformed, and refuses only when the spans are asked for', () => {
    // ARRANGE
    const malformed = { ...output(savedRow()), traces: [{ spans: [] }] };

    // ACT
    const run = runFromOutput(malformed);

    // ASSERT
    expect(run.rows).toHaveLength(1);
    expect(() => run.spans).toThrow(/trace without a traceId/);
  });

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
    const [row] = rowsFromOutput(
      output(savedRow({ error: failure, success: false, failureReason: PROMPTFOO_FAILURE_ERROR })),
    );

    // ASSERT
    expect(row).toMatchObject({ error: failure, success: false });
  });

  it('drops the error of a row that only failed a grader, so a re-grade can score it again', () => {
    // ARRANGE
    const reason = 'output has no Why I ask line';

    // ACT
    const [row] = rowsFromOutput(output(savedRow({ error: reason, success: false, failureReason: GRADER_FAILURE })));

    // ASSERT
    expect(row?.error).toBeUndefined();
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

  it('leaves the prompt and vars out for a row stored without them, so the replay can skip it', () => {
    // ARRANGE
    const stored = savedRow({ vars: undefined, prompt: undefined });

    // ACT
    const [row] = rowsFromOutput(output(stored));

    // ASSERT
    expect(row).not.toHaveProperty('vars');
    expect(row).not.toHaveProperty('prompt');
  });
});
