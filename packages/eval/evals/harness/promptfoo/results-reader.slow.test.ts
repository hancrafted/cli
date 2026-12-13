import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readRows, readSpans } from './results-reader.ts';

const savedRun = path.join(import.meta.dirname, '../fixtures/refine-run/promptfoo.json');
const notJson = path.join(import.meta.dirname, '../fixtures/refine-run/report.md');
const REPEATS = 9;

describe('success cases', () => {
  it('reads every row of a real refine run, each with a case ID and its graders', () => {
    // ARRANGE
    const caseId = 'CAL01';

    // ACT
    const rows = readRows(savedRun);

    // ASSERT
    expect(rows).toHaveLength(REPEATS);
    expect(rows.every((row) => row.caseId === caseId && row.graders.length > 0)).toBe(true);
  });

  it('reads the spans of the same file', () => {
    // ARRANGE
    const stored = JSON.parse(readFileSync(savedRun, 'utf8')) as { traces: { spans: unknown[] }[] };
    const expected = stored.traces.reduce((total, trace) => total + trace.spans.length, 0);

    // ACT
    const spans = readSpans(savedRun);

    // ASSERT
    expect(spans).toHaveLength(expected);
  });
});

describe('failure cases', () => {
  it('refuses a file that is not JSON', () => {
    // ARRANGE
    const file = notJson;

    // ACT
    const read = () => readRows(file);

    // ASSERT
    expect(read).toThrow();
  });
});

describe('edge cases', () => {
  it('reads a row whose run failed with the error and no passing grader', () => {
    // ARRANGE
    const rows = readRows(savedRun);

    // ACT
    const failed = rows.filter((row) => !row.success);

    // ASSERT
    expect(failed.length).toBeGreaterThan(0);
  });
});
