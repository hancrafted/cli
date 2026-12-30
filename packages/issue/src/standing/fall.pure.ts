import { reversedMove } from '../evidence/held-parts.pure.ts';
import { LAG_OF_AN_EVENT } from '../ticket/lag.pure.ts';
import type { PartVerdict } from '../record/verdict.types.ts';
import { newestOverruled, onePerTicket, overruledOfLast, sinceSwitch } from './counted.pure.ts';
import { firstEarned, standingEarned, watchedFrom } from './in-ledger.pure.ts';
import { barOf, partOf, seenOf } from './part-of.pure.ts';
import { isSameVersion } from './same-version.pure.ts';
import { missedScore, scoreProblem } from './scores.pure.ts';
import type { Counted, PartFacts, Overruled } from './standing.types.ts';

const verdictsOf = (facts: PartFacts, part: string): readonly PartVerdict[] =>
  seenOf(facts, part).verdicts.filter((each) => each.part === part && isSameVersion(each.version, facts.version));

const countedIn = (facts: PartFacts, part: string): readonly Counted[] =>
  onePerTicket(sinceSwitch(verdictsOf(facts, part), watchedFrom(facts, part)));

function overruledWhileWatched(facts: PartFacts, part: string): readonly Overruled[] {
  const { fields = [] } = partOf(facts, part);
  const { keeps } = barOf(facts, part);
  if (keeps === undefined) return [];
  const counted = countedIn(facts, part);
  const each = fields.length === 0 ? [undefined] : fields;
  return each.map((field) => overruledOfLast(counted, keeps, field));
}

export const overruledSince = (facts: PartFacts, part: string): readonly Overruled[] =>
  partOf(facts, part).since === undefined ? [] : overruledWhileWatched(facts, part);

const isAfterProof = (time: number, provenFrom: number): boolean => time + LAG_OF_AN_EVENT >= provenFrom;

function overruledTooOften(facts: PartFacts, part: string, provenFrom: number): string | undefined {
  if (seenOf(facts, part).unread !== undefined) return undefined;
  const { keeps = { of: 0, least: 0 } } = barOf(facts, part);
  const counted = countedIn(facts, part);
  const found = overruledWhileWatched(facts, part).find(
    ({ field, overruled, allowed }) =>
      overruled > allowed && isAfterProof(newestOverruled(counted, keeps, field), provenFrom),
  );
  if (found === undefined) return undefined;
  const { field = part, overruled, of, allowed } = found;
  return `${field}: ${overruled} of the last ${of} decisions were overruled since ${watchedFrom(facts, part)}, more than ${allowed}`;
}

function overruledOnce(facts: PartFacts, part: string, provenFrom: number): string | undefined {
  const found = countedIn(facts, part).find(
    (each) => each.verdict === 'overruled' && isAfterProof(each.overruledBy, provenFrom),
  );
  if (found === undefined) return undefined;
  return `a decision on ticket ${found.ticket} was overruled since ${watchedFrom(facts, part)}`;
}

function missedSinceEarned(facts: PartFacts, part: string, provenFrom: number): string | undefined {
  const { score } = barOf(facts, part);
  if (scoreProblem(facts, score) !== undefined) return undefined;
  const first = firstEarned(facts, part);
  const from = first?.proof.score?.at ?? first?.at;
  return missedScore(facts, score, from === undefined ? undefined : Math.max(Date.parse(from), provenFrom));
}

function reversedSinceEarned(facts: PartFacts, part: string, provenFrom: number): string | undefined {
  const settled = seenOf(facts, part).settled.filter(
    ({ reversal }) => reversal !== undefined && isAfterProof(reversal.at, provenFrom),
  );
  return reversedMove(settled, watchedFrom(facts, part));
}

function provenAnewFrom(facts: PartFacts, part: string): number {
  const standing = standingEarned(facts, part);
  const isProvenAnew = standing !== undefined && standing !== firstEarned(facts, part);
  return isProvenAnew ? Date.parse(standing.proof.from) : Number.NEGATIVE_INFINITY;
}

export function fallOf(facts: PartFacts, part: string, provenFrom = provenAnewFrom(facts, part)): string | undefined {
  const overruled = barOf(facts, part).keeps === undefined ? overruledOnce : overruledTooOften;
  return (
    reversedSinceEarned(facts, part, provenFrom) ??
    missedSinceEarned(facts, part, provenFrom) ??
    overruled(facts, part, provenFrom)
  );
}
