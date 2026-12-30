import type { ScoreName } from '../config/config.types.ts';
import { differingIn, isSameVersion } from './same-version.pure.ts';
import type { PartFacts, ScoreOfVersion } from './standing.types.ts';

export const SCORE_NAMES: Readonly<Record<ScoreName, string>> = { labels: 'label score', checks: 'check score' };

export const scoreProblem = (
  { problems }: Pick<PartFacts, 'problems'>,
  score: ScoreName | undefined,
): string | undefined => (score === undefined ? undefined : problems[score]?.[0]);

const missedLast = (left: ScoreOfVersion, right: ScoreOfVersion): number =>
  Date.parse(left.at) - Date.parse(right.at) || Number(right.met) - Number(left.met);

const newestOf = (measured: readonly ScoreOfVersion[]): ScoreOfVersion | undefined =>
  measured.toSorted(missedLast).at(-1);

const ofThisVersion = (
  { measured, version, setHashes }: PartFacts,
  score: ScoreName | undefined,
): readonly ScoreOfVersion[] =>
  measured.filter(
    (each) =>
      each.score === score &&
      each.setHash === setHashes[score] &&
      each.notAsToday === undefined &&
      isSameVersion(each.version, version),
  );

export const newestScore = (facts: PartFacts, score: ScoreName | undefined): ScoreOfVersion | undefined =>
  newestOf(ofThisVersion(facts, score));

export function missedScore(facts: PartFacts, score: ScoreName | undefined, from = Infinity): string | undefined {
  if (score === undefined) return undefined;
  const newest = newestScore(facts, score);
  const isLater = ({ at }: ScoreOfVersion): boolean => Date.parse(at) >= from;
  const missed = newestOf(
    ofThisVersion(facts, score).filter((each) => !each.met && (each === newest || isLater(each))),
  );
  if (missed === undefined) return undefined;
  const which = missed === newest ? 'the newest' : 'a';
  return `${which} ${SCORE_NAMES[score]} of this version, of ${missed.at}, missed its bar: ${missed.progress}`;
}

export function missingScore(facts: PartFacts, score: ScoreName | undefined): string | undefined {
  if (score === undefined || newestScore(facts, score) !== undefined) return undefined;
  const name = SCORE_NAMES[score];
  const met = newestOf(facts.measured.filter((each) => each.score === score && each.met));
  if (met === undefined) return `no ${name} of this version on today's set is measured`;
  const differing = differingIn(met.version, facts.version);
  if (differing.length > 0) return `the ${name} that met its bar had another ${differing.join(' and ')} than now`;
  if (met.notAsToday !== undefined) return `the ${name} that met its bar had another ${met.notAsToday} than now`;
  return `the ${name} that met its bar was measured on another set than today's`;
}

export function scoreLine(facts: PartFacts, score: ScoreName | undefined): string | null {
  if (score === undefined) return null;
  return `${SCORE_NAMES[score]}: ${newestScore(facts, score)?.progress ?? 'not measured'}`;
}
