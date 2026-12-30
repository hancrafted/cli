import { leftIn } from '../score/agent-run.pure.ts';
import { DEFAULT_MODEL } from '../score/basis-of-result.pure.ts';
import type { ScoreResult } from '../score/score.types.ts';
import type { ComparedBasis, Compared, Comparison, Coverage, Sameness } from './compare.types.ts';
import { rulesBetween } from './rules.pure.ts';
import { ticketsBetween } from './tickets.pure.ts';

const READ_BY: Readonly<Record<ComparedBasis, (result: ScoreResult) => string | boolean | null | undefined>> = {
  config: ({ hashes }) => hashes.config,
  reading: ({ hashes }) => hashes.reading,
  skill: ({ hashes }) => hashes.skill,
  message: ({ hashes }) => hashes.message,
  model: ({ model }) => model,
  effort: ({ effort }) => effort,
  agent: ({ agent }) => agent,
  standIn: ({ standIn }) => standIn,
  set: ({ hashes }) => hashes.set,
  code: ({ codeAt }) => codeAt,
  hancrafted: ({ hancrafted }) => hancrafted,
};

function sourceProblem(first: ScoreResult, second: ScoreResult): string | undefined {
  if (first.source !== undefined && second.source !== undefined) {
    if (first.source === second.source) return undefined;
    return `the results are of different ticket files: ${first.source} and ${second.source}`;
  }
  if (first.hashes.set === second.hashes.set) return undefined;
  return 'the results are of different sets, and one of them does not name its ticket file';
}

const UNNAMED: ReadonlyMap<string, string | null> = new Map([
  ['model', DEFAULT_MODEL],
  ['effort', null],
]);

function basisBetween(first: ScoreResult, second: ScoreResult): Comparison['basis'] {
  const sameness = Object.entries(READ_BY).map(([name, read]): readonly [string, Sameness] => {
    if (read(first) !== read(second)) return [name, 'differs'];
    return [name, UNNAMED.has(name) && read(first) === UNNAMED.get(name) ? 'unknown' : 'same'];
  });
  return Object.fromEntries(sameness) as Comparison['basis'];
}

const ranTheSame = ({ basis }: Pick<Comparison, 'basis'>): boolean =>
  Object.entries(basis).every(([name, sameness]) => name === 'set' || sameness === 'same');

const coverageOf = (result: ScoreResult): Coverage => ({
  notSelected: result.notSelected ?? 'not stored',
  withoutAnswer: leftIn(result),
  standIn: result.standIn,
});

export function compareResults(first: ScoreResult, second: ScoreResult): Compared {
  const problem = sourceProblem(first, second);
  if (problem !== undefined) return { kind: 'refused', problem };
  const basis = basisBetween(first, second);
  const tickets = ticketsBetween(first, second);
  const coverage = { first: coverageOf(first), second: coverageOf(second) };
  const byAgents = !first.standIn && !second.standIn;
  const variation =
    byAgents && ranTheSame({ basis }) ? tickets.changed.filter(({ text }) => text === 'same').length : 0;
  const rules = rulesBetween(first, second);
  return { kind: 'compared', comparison: { basis, coverage, variation, ...tickets, rules } };
}

const isPartial = ({ notSelected }: Coverage): boolean => notSelected === 'not stored' || notSelected.length > 0;

export const isIncomplete = (comparison: Comparison): boolean => {
  const { coverage, appeared, disappeared, failedInFirst, failedInSecond, failedInBoth } = comparison;
  if (isPartial(coverage.first) || isPartial(coverage.second)) return true;
  return [appeared, disappeared, failedInFirst, failedInSecond, failedInBoth]
    .flat()
    .some(({ before, after }) => 'problem' in before || 'problem' in after);
};
