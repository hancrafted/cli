import { describe, expect, it } from 'vitest';
import { passReport, reportMarkdown } from './report.pure.ts';
import type { RunRow } from './run-rows.types.ts';

const row = (provider: string, description: string, metadata: RunRow['metadata']): RunRow => ({
  provider,
  description,
  success: true,
  output: '',
  metadata,
  graders: [],
});

const markdownOf = (...rows: RunRow[]): string => reportMarkdown(passReport(rows));

const measured = (milliseconds: number, inputTokens: number, costDollars: number) => ({
  milliseconds,
  usage: { inputTokens, cachedInputTokens: 1, outputTokens: 2, costDollars },
});

describe('success cases', () => {
  it('sums tokens and cost and takes the median duration of each provider, over all its cases', () => {
    // ARRANGE
    const rows = [
      row('claude', 'a', measured(1000, 10, 0.1)),
      row('claude', 'a', measured(9000, 20, 0.2)),
      row('claude', 'b', measured(2000, 30, 0.3)),
    ];
    const expected = '| claude | 3 | 60 | 3 | 6 | 0.6000 | not reported | 2.0 |';

    // ACT
    const markdown = markdownOf(...rows);

    // ASSERT
    expect(markdown).toContain(expected);
  });

  it('takes the mean of the two middle durations of an even number of runs', () => {
    // ARRANGE
    const rows = [row('claude', 'a', { milliseconds: 1000 }), row('claude', 'a', { milliseconds: 4000 })];
    const expected = '| claude | 2 | not reported | not reported | not reported | not reported | not reported | 2.5 |';

    // ACT
    const markdown = markdownOf(...rows);

    // ASSERT
    expect(markdown).toContain(expected);
  });
});

describe('failure cases', () => {
  it('says how many runs a sum covers when some runs do not report the number', () => {
    // ARRANGE
    const rows = [
      row('copilot', 'a', { milliseconds: 1000, usage: { inputTokens: 5, premiumRequests: 1 } }),
      row('copilot', 'a', { milliseconds: 1000, usage: { premiumRequests: 1 } }),
    ];
    const expected = '| copilot | 2 | 5 (1 of 2 runs) | not reported | not reported | not reported | 2 | 1.0 |';

    // ACT
    const markdown = markdownOf(...rows);

    // ASSERT
    expect(markdown).toContain(expected);
  });
});

describe('edge cases', () => {
  it('reads a run stored before runs were measured, and one with a malformed measure', () => {
    // ARRANGE
    const rows = [row('old', 'a', {}), row('old', 'a', { milliseconds: 'soon', usage: [1] })];
    const expected = `| old | 2 |${' not reported |'.repeat(6)}`;

    // ACT
    const markdown = markdownOf(...rows);

    // ASSERT
    expect(markdown).toContain(expected);
  });
});
