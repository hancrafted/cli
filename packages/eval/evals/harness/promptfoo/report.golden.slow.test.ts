import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { passReport, reportMarkdown } from '../report.pure.ts';
import { readRun } from './results-reader.ts';

const fixtures = path.join(import.meta.dirname, '../fixtures');
const RUNS = ['refine-run', 'llm-rubric-run'];
const savedRun = path.join(fixtures, 'refine-run/promptfoo.json');
const goldenReport = path.join(fixtures, 'refine-run/report.md');

describe('success cases', () => {
  it.each(RUNS)('builds the %s report.md byte-identical to the one saved before the row contract', (run) => {
    // ARRANGE
    const expected = readFileSync(path.join(fixtures, run, 'report.md'), 'utf8');

    // ACT
    const markdown = reportMarkdown(passReport(readRun(path.join(fixtures, run, 'promptfoo.json')).rows));

    // ASSERT
    expect(markdown).toBe(expected);
  });
});

describe('failure cases', () => {
  it('refuses a file that is not promptfoo output', () => {
    // ARRANGE
    const notPromptfoo = goldenReport;

    // ACT
    const read = () => readRun(notPromptfoo);

    // ASSERT
    expect(read).toThrow();
  });
});

describe('edge cases', () => {
  it('keeps one report entry per provider and case ID across the three repeats', () => {
    // ARRANGE
    const providers = 3;

    // ACT
    const report = passReport(readRun(savedRun).rows);

    // ASSERT
    expect(report).toHaveLength(providers);
  });
});
