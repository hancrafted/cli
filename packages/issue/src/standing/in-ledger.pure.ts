import type { BarConfig } from '../config/config.types.ts';
import type { Earned, Fallen, LedgerEntry } from './ledger.types.ts';
import { barOf, partOf, sinceOf } from './part-of.pure.ts';
import { isSameVersion } from './same-version.pure.ts';
import type { PartFacts } from './standing.types.ts';

const timeOf = ({ at }: LedgerEntry): number => Date.parse(at);

const isEarned = (entry: LedgerEntry): entry is Earned => entry.kind === 'earned';

const isFallen = (entry: LedgerEntry): entry is Fallen => entry.kind === 'fallen';

export const barText = ({ score, confirmed, keeps }: BarConfig): string =>
  JSON.stringify([score ?? null, confirmed ?? null, keeps === undefined ? null : [keeps.of, keeps.least]]);

const entriesOf = ({ entries, version }: PartFacts, part: string): readonly LedgerEntry[] =>
  entries
    .filter((entry) => entry.part === part && isSameVersion(entry.version, version))
    .toSorted((left, right) => timeOf(left) - timeOf(right));

export const newestFall = (facts: PartFacts, part: string): Fallen | undefined =>
  entriesOf(facts, part).findLast(isFallen);

export function lastFall(facts: PartFacts, part: string): number {
  const fall = newestFall(facts, part);
  return fall === undefined ? Number.NEGATIVE_INFINITY : timeOf(fall);
}

function earnedAfterFalls(facts: PartFacts, part: string): readonly Earned[] {
  const fell = lastFall(facts, part);
  return entriesOf(facts, part)
    .filter(isEarned)
    .filter(({ proof }) => fell < Date.parse(proof.from));
}

export const firstEarned = (facts: PartFacts, part: string): Earned | undefined => earnedAfterFalls(facts, part)[0];

export function standingEarned(facts: PartFacts, part: string): Earned | undefined {
  const { score } = barOf(facts, part);
  const setHash = score === undefined ? undefined : facts.setHashes[score];
  return earnedAfterFalls(facts, part).find((entry) => entry.bar === facts.bars[part] && entry.setHash === setHash);
}

export const isEarnedOnlyBefore = (facts: PartFacts, part: string): boolean =>
  facts.bars[part] !== undefined && firstEarned(facts, part) !== undefined && standingEarned(facts, part) === undefined;

export const isEarnedAnew = (facts: PartFacts, part: string): boolean =>
  firstEarned(facts, part) !== standingEarned(facts, part);

const watchOf = ({ at, proof }: Earned): string => (proof.tickets === undefined ? proof.from : at);

export function watchedFrom(facts: PartFacts, part: string): string {
  const [earliest] = [firstEarned(facts, part), standingEarned(facts, part)]
    .flatMap((earned) => (earned === undefined ? [] : [watchOf(earned)]))
    .toSorted((left, right) => Date.parse(left) - Date.parse(right));
  return earliest ?? sinceOf(facts, part);
}

export const isScoredNext = (facts: PartFacts, part: string): boolean =>
  facts.beforeScore !== undefined &&
  barOf(facts, part).score === facts.beforeScore &&
  (firstEarned(facts, part) !== undefined || facts.brokenEntries.length > 0);

export function isSwitchedOn(facts: PartFacts, part: string): boolean {
  const earned = standingEarned(facts, part);
  return partOf(facts, part).step === 2 && earned !== undefined && timeOf(earned) < Date.parse(sinceOf(facts, part));
}
