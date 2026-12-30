import type { Scored } from '../score/tally.types.ts';
import { isJudged, talliesOf } from '../score/tally.pure.ts';
import type { Version } from '../record/verdict.types.ts';
import type { Tally } from '../score/score.types.ts';
import type { ScoreOfVersion, Skills } from './standing.types.ts';

function progressOf(tallies: readonly Tally[]): string {
  const [first] = tallies;
  const isOneBar = tallies.every(({ bar }) => bar === first?.bar);
  const each = tallies.map(({ field, after, outOf, bar }) => {
    const needs = isOneBar ? '' : ` (needs ${bar})`;
    return `${field} ${after} of ${outOf}${needs}`;
  });
  return [...each, ...(isOneBar && first !== undefined ? [`needs ${first.bar}`] : [])].join(', ');
}

export function measuredLabels(scored: Scored, skills: Skills): ScoreOfVersion | undefined {
  const { result } = scored;
  if (!result.complete || !isJudged(scored)) return undefined;
  const tallies = talliesOf(scored).filter(({ scorer }) => scorer === 'agent');
  const { agent, model, effort, hashes } = result;
  const version: Version = {
    agent,
    model,
    effort,
    skillHash: hashes.skill === skills.triage ? skills.sent : hashes.skill,
    fieldsHash: hashes.config,
  };
  return {
    score: 'labels',
    version,
    setHash: hashes.set,
    at: result.at,
    ...(hashes.message === skills.message ? {} : { notAsToday: 'message' }),
    met: tallies.length > 0 && tallies.every(({ met }) => met),
    progress: progressOf(tallies),
  };
}
