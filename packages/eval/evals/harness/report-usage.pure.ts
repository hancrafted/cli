import type { AgentUsage } from '@hancrafted/kernel';
import { isRecord } from './guards.pure.ts';

export interface RunMeasures {
  readonly milliseconds?: number;
  readonly usage: AgentUsage;
}

export interface ProviderRuns {
  readonly provider: string;
  readonly measures: readonly RunMeasures[];
}

const NOT_REPORTED = 'not reported';

const numberIn = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);

export function measuresOf({ milliseconds, usage }: Readonly<Record<string, unknown>>): RunMeasures {
  const reported = isRecord(usage) ? usage : {};
  return {
    milliseconds: numberIn(milliseconds),
    usage: {
      inputTokens: numberIn(reported.inputTokens),
      cachedInputTokens: numberIn(reported.cachedInputTokens),
      outputTokens: numberIn(reported.outputTokens),
      costDollars: numberIn(reported.costDollars),
      premiumRequests: numberIn(reported.premiumRequests),
    },
  };
}

function sumCell(values: readonly (number | undefined)[], format: (sum: number) => string = String): string {
  const reported = values.filter((value) => value !== undefined);
  if (reported.length === 0) return NOT_REPORTED;
  const sum = format(reported.reduce((total, value) => total + value, 0));
  return reported.length === values.length ? sum : `${sum} (${reported.length} of ${values.length} runs)`;
}

function medianCell(values: readonly (number | undefined)[]): string {
  const sorted = values.filter((value) => value !== undefined).toSorted((a, b) => a - b);
  if (sorted.length === 0) return NOT_REPORTED;
  const middle = sorted.slice(Math.floor((sorted.length - 1) / 2), Math.floor(sorted.length / 2) + 1);
  const median = middle.reduce((total, value) => total + value, 0) / middle.length;
  const seconds = (median / 1000).toFixed(1);
  return sorted.length === values.length ? seconds : `${seconds} (${sorted.length} of ${values.length} runs)`;
}

function row(provider: string, measures: readonly RunMeasures[]): string {
  const usage = measures.map((measure) => measure.usage);
  const cells = [
    provider,
    String(measures.length),
    sumCell(usage.map(({ inputTokens }) => inputTokens)),
    sumCell(usage.map(({ cachedInputTokens }) => cachedInputTokens)),
    sumCell(usage.map(({ outputTokens }) => outputTokens)),
    sumCell(
      usage.map(({ costDollars }) => costDollars),
      (sum) => sum.toFixed(4),
    ),
    sumCell(usage.map(({ premiumRequests }) => premiumRequests)),
    medianCell(measures.map(({ milliseconds }) => milliseconds)),
  ];
  return `| ${cells.join(' | ')} |`;
}

export function usageTable(entries: readonly ProviderRuns[]): string[] {
  const providers = new Map<string, RunMeasures[]>();
  for (const { provider, measures } of entries) {
    providers.set(provider, [...(providers.get(provider) ?? []), ...measures]);
  }
  return [
    '## Usage',
    '',
    'Sums over the runs of each provider, and the median duration of one run. Input tokens hold the cached ones. A number that only some runs report names how many.',
    '',
    '| Provider | Runs | Input tokens | Cached input tokens | Output tokens | Cost (dollars) | Premium requests | Median duration (seconds) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...[...providers].map(([provider, measures]) => row(provider.replaceAll('|', '\\|'), measures)),
    '',
  ];
}
