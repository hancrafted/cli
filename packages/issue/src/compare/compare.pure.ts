import { DEFAULT_MODEL } from '../score/basis-of-result.pure.ts';
import type { ScoreResult } from '../score/score.types.ts';
import type { Basis, Compared, Comparison, Sameness } from './compare.types.ts';
import { rulesBetween } from './rules.pure.ts';
import { ticketsBetween } from './tickets.pure.ts';

const READ_BY: Readonly<Record<Basis, (result: ScoreResult) => string | boolean | null | undefined>> = {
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

function basisBetween(first: ScoreResult, second: ScoreResult): Comparison['basis'] {
  const sameness = Object.entries(READ_BY).map(([basis, read]): readonly [string, Sameness] => {
    if (read(first) !== read(second)) return [basis, 'differs'];
    return [basis, basis === 'model' && first.model === DEFAULT_MODEL ? 'unknown' : 'same'];
  });
  return Object.fromEntries(sameness) as Comparison['basis'];
}

export const ranTheSame = ({ basis }: Pick<Comparison, 'basis'>): boolean =>
  Object.entries(basis).every(([name, sameness]) => name === 'set' || sameness === 'same');

export function compareResults(first: ScoreResult, second: ScoreResult): Compared {
  const problem = sourceProblem(first, second);
  if (problem !== undefined) return { kind: 'refused', problem };
  const basis = basisBetween(first, second);
  const tickets = ticketsBetween(first, second);
  const variation = ranTheSame({ basis }) ? tickets.changed.filter(({ text }) => text === 'same').length : 0;
  return { kind: 'compared', comparison: { basis, variation, ...tickets, rules: rulesBetween(first, second) } };
}

export const isIncomplete = (comparison: Comparison): boolean => {
  const { appeared, disappeared, failedInFirst, failedInSecond, failedInBoth } = comparison;
  return [appeared, disappeared, failedInFirst, failedInSecond, failedInBoth]
    .flat()
    .some(({ before, after }) => 'problem' in before || 'problem' in after);
};
