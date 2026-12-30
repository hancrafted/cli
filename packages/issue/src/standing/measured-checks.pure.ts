import { barsOf, isWhole } from '../replay/bars.pure.ts';
import type { Bar, ReplayJudged } from '../replay/bars.types.ts';
import type { ScoreOfVersion } from './standing.types.ts';

const PROGRESS: Readonly<Record<Bar['name'], (bar: Bar) => string>> = {
  bugs: ({ measured, outOf, needs }) => `${measured} of ${outOf} bugs with 3 of 3 checks right, needs ${needs}`,
  unconfirmed: ({ measured, outOf, needs }) => `${measured} of ${outOf} scripts hold on the old code, at most ${needs}`,
};

export function measuredChecks(scored: ReplayJudged, message: string): ScoreOfVersion | undefined {
  const { result } = scored;
  if (!result.complete || !isWhole(scored)) return undefined;
  const { agent, model, effort, hashes, at } = result;
  const bars = barsOf(scored);
  return {
    score: 'checks',
    version: { agent, model, effort, skillHash: hashes.skill, fieldsHash: hashes.config },
    setHash: hashes.set,
    at,
    ...(hashes.message === message ? {} : { notAsToday: 'message' }),
    met: bars.every(({ met }) => met),
    progress: bars.map((bar) => PROGRESS[bar.name](bar)).join('; '),
  };
}
