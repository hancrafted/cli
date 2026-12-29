import type { AgentUsage } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { corrected, isRight, labelsOf } from './expected.pure.ts';
import { keywordLabels } from './keyword.pure.ts';
import type { Correction, Labels, ScoreCase, ScoreResult, ScoreSet, Tally } from './score.types.ts';
import type { Scored, Spending } from './tally.types.ts';

const DOLLARS_PER_INPUT_TOKEN = (0.042 / 1_000_000) * 1.05;

export function casesOf({ set, result }: Pick<Scored, 'set' | 'result'>): readonly ScoreCase[] {
  if (result.selected.length === set.cases.length) return set.cases;
  return set.cases.filter((each) => result.selected.includes(each.id));
}

export const isPartial = ({ set, result }: Pick<Scored, 'set' | 'result'>): boolean =>
  result.selected.length < set.cases.length;

function agentLabels({ result }: Scored, { id }: ScoreCase): Labels | undefined {
  const proposal = result.results[id]?.agent.proposal;
  return proposal === undefined ? undefined : labelsOf(proposal);
}

type Scorer = readonly [Tally['scorer'], (scored: Scored, each: ScoreCase) => Labels | undefined];

const scorersOf = ({ result }: Scored): readonly Scorer[] => [
  ['agent', agentLabels],
  ['keyword rule', ({ set, config }, { ticket }) => keywordLabels(ticket, config.fields, set.keywords)],
  ...(result.jev ? [['Jev', (given, { id }) => given.result.results[id]?.jev?.labels] satisfies Scorer] : []),
];

const rightIn = (field: string, cases: readonly ScoreCase[], named: (each: ScoreCase) => Labels | undefined): number =>
  cases.filter((each) => {
    const labels = named(each);
    const expected = each.expected[field];
    return labels !== undefined && expected !== undefined && isRight(labels[field] ?? [], expected);
  }).length;

export function talliesOf(scored: Scored): readonly Tally[] {
  const before = casesOf(scored);
  const after = corrected(before, scored.corrections);
  return Object.entries(scored.set.bars).flatMap(([field, bar]) =>
    scorersOf(scored).map(([scorer, labels]) => {
      const named = (each: ScoreCase) => labels(scored, each);
      const right = rightIn(field, after, named);
      const met = !isPartial(scored) && right >= bar;
      return { field, scorer, bar, met, before: rightIn(field, before, named), after: right, outOf: before.length };
    }),
  );
}

export const barsMet = (tallies: readonly Tally[]): boolean =>
  tallies.filter((tally) => tally.scorer === 'agent').every((tally) => tally.met);

export function unprovenOf(
  { set, corrections }: { set: ScoreSet; corrections: readonly Correction[] },
  { fields }: TriageConfig,
): readonly string[] {
  const cases = corrected(set.cases, corrections);
  return Object.keys(set.bars).flatMap((field) =>
    Object.keys(fields[field]?.values ?? {})
      .filter((value) => !cases.some((each) => each.expected[field]?.must.includes(value)))
      .map((value) => `${field}: ${value}`),
  );
}

function medianOf(values: readonly number[]): number | undefined {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const [low, high] = [sorted[sorted.length % 2 === 0 ? middle - 1 : middle], sorted[middle]];
  return low === undefined || high === undefined ? undefined : (low + high) / 2;
}

function totalOf(usages: readonly (AgentUsage | undefined)[], key: keyof AgentUsage): Spending['total'] {
  const reported = usages.flatMap((usage) => (usage?.[key] === undefined ? [] : [usage[key]]));
  if (reported.length === 0) return undefined;
  return { sum: reported.reduce((sum, value) => sum + value, 0), runs: reported.length };
}

export function spendingOf({ results }: ScoreResult, of: 'agent' | 'jev') {
  const runs = Object.values(results).flatMap((each) => (each[of] === undefined ? [] : [each[of]]));
  const usages = runs.map((run) => run.usage);
  const input = totalOf(usages, 'inputTokens');
  return {
    runs: runs.length,
    input,
    cached: totalOf(usages, 'cachedInputTokens'),
    output: totalOf(usages, 'outputTokens'),
    dollars: totalOf(usages, 'costDollars'),
    premiumRequests: totalOf(usages, 'premiumRequests'),
    computedDollars: input === undefined ? undefined : input.sum * DOLLARS_PER_INPUT_TOKEN,
    medianMilliseconds: medianOf(runs.flatMap((run) => (run.milliseconds === undefined ? [] : [run.milliseconds]))),
  };
}
