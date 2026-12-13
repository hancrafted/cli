import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readRun } from './results-reader.ts';

const savedRun = path.join(import.meta.dirname, '../fixtures/refine-run/promptfoo.json');
const notJson = path.join(import.meta.dirname, '../fixtures/refine-run/report.md');
const REPEATS = 9;

describe('success cases', () => {
  it('reads every row of a real refine run, each with a case ID and its graders', () => {
    // ARRANGE
    const caseId = 'CAL01';

    // ACT
    const { rows } = readRun(savedRun);
    const expected = Array<unknown>(REPEATS).fill(
      expect.objectContaining({ caseId, graders: expect.arrayContaining([expect.anything()]) }),
    );

    // ASSERT
    expect(rows).toEqual(expected);
  });

  it('reads the spans of the same file', () => {
    // ARRANGE
    const stored = JSON.parse(readFileSync(savedRun, 'utf8')) as { traces: { spans: unknown[] }[] };
    const expected = stored.traces.reduce((total, trace) => total + trace.spans.length, 0);

    // ACT
    const { spans } = readRun(savedRun);

    // ASSERT
    expect(spans).toHaveLength(expected);
  });
});

describe('failure cases', () => {
  it('refuses a file that is not JSON', () => {
    // ARRANGE
    const file = notJson;

    // ACT
    const read = () => readRun(file);

    // ASSERT
    expect(read).toThrow();
  });
});

describe('edge cases', () => {
  it('reads a row whose run failed with its stored error', () => {
    // ARRANGE
    const { rows } = readRun(savedRun);

    // ACT
    const failed = rows.filter((row) => !row.success);

    // ASSERT
    expect(failed).not.toHaveLength(0);
    expect(failed).toEqual(
      Array<unknown>(failed.length).fill(expect.objectContaining({ success: false, error: expect.any(String) })),
    );
  });
});
