import type { Proposal } from '../triage/proposal.types.ts';
import type { Correction, Expectation, Labels, ScoreCase } from './score.types.ts';

export const isRight = (named: readonly string[], { must, may }: Expectation): boolean =>
  must.every((value) => named.includes(value)) && named.every((value) => may.includes(value));

export const labelsOf = ({ fields }: Proposal): Labels =>
  Object.fromEntries(Object.entries(fields).map(([name, choices]) => [name, choices.map((choice) => choice.value)]));

export function corrected(cases: readonly ScoreCase[], corrections: readonly Correction[]): readonly ScoreCase[] {
  return cases.map((each) => {
    const own = corrections.filter((correction) => correction.case === each.id);
    const changes = Object.fromEntries(own.map(({ field, expected }) => [field, expected]));
    return own.length === 0 ? each : { ...each, expected: { ...each.expected, ...changes } };
  });
}
