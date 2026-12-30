import type { BarConfig } from '../config/config.types.ts';
import type { Earned, Fallen, LedgerEntry } from './ledger.types.ts';
import { barOf, partOf, sinceOf } from './part-of.pure.ts';
import { isSameVersion } from './same-version.pure.ts';
import type { Facts } from './standing.types.ts';

const timeOf = ({ at }: LedgerEntry): number => Date.parse(at);

const isEarned = (entry: LedgerEntry): entry is Earned => entry.kind === 'earned';

const isFallen = (entry: LedgerEntry): entry is Fallen => entry.kind === 'fallen';

export const barText = ({ score, confirmed, keeps }: BarConfig): string =>
  JSON.stringify([score ?? null, confirmed ?? null, keeps === undefined ? null : [keeps.of, keeps.least]]);

const entriesOf = ({ entries, version }: Facts, part: string): readonly LedgerEntry[] =>
  entries
    .filter((entry) => entry.part === part && isSameVersion(entry.version, version))
    .toSorted((left, right) => timeOf(left) - timeOf(right));

export const newestFall = (facts: Facts, part: string): Fallen | undefined => entriesOf(facts, part).findLast(isFallen);

export function lastFall(facts: Facts, part: string): number {
  const fall = newestFall(facts, part);
  return fall === undefined ? Number.NEGATIVE_INFINITY : timeOf(fall);
}

export function standingEarned(facts: Facts, part: string): Earned | undefined {
  const { score } = barOf(facts, part);
  const setHash = score === undefined ? undefined : facts.setHashes[score];
  const fell = lastFall(facts, part);
  return entriesOf(facts, part)
    .filter(isEarned)
    .find(
      (entry) => entry.bar === facts.bars[part] && entry.setHash === setHash && fell < Date.parse(entry.proof.from),
    );
}

export const watchedFrom = (facts: Facts, part: string): string =>
  standingEarned(facts, part)?.at ?? sinceOf(facts, part);

export function isSwitchedOn(facts: Facts, part: string): boolean {
  const earned = standingEarned(facts, part);
  return partOf(facts, part).step === 2 && earned !== undefined && timeOf(earned) < Date.parse(sinceOf(facts, part));
}
