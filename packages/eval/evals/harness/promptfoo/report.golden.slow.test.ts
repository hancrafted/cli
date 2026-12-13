import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { passReport, reportMarkdown } from '../report.pure.ts';
import { readRows } from './results-reader.ts';

const fixtures = path.join(import.meta.dirname, '../fixtures/refine-run');
const savedRun = path.join(fixtures, 'promptfoo.json');
const goldenReport = path.join(fixtures, 'report.md');

describe('success cases', () => {
  it('builds a report.md byte-identical to the one saved before the row contract', () => {
    // ARRANGE
    const expected = readFileSync(goldenReport, 'utf8');

    // ACT
    const markdown = reportMarkdown(passReport(readRows(savedRun)));

    // ASSERT
    expect(markdown).toBe(expected);
  });
});

describe('failure cases', () => {
  it('refuses a file that is not promptfoo output', () => {
    // ARRANGE
    const notPromptfoo = goldenReport;

    // ACT
    const read = () => readRows(notPromptfoo);

    // ASSERT
    expect(read).toThrow();
  });
});

describe('edge cases', () => {
  it('keeps one report entry per provider and case ID across the three repeats', () => {
    // ARRANGE
    const providers = 3;

    // ACT
    const report = passReport(readRows(savedRun));

    // ASSERT
    expect(report).toHaveLength(providers);
  });
});
