import { reversedMove } from '../evidence/held-parts.pure.ts';
import type { PartVerdict } from '../record/verdict.types.ts';
import { onePerTicket, overruledOfLast, sinceSwitch } from './counted.pure.ts';
import { standingEarned, watchedFrom } from './in-ledger.pure.ts';
import { barOf, partOf, seenOf } from './part-of.pure.ts';
import { isSameVersion } from './same-version.pure.ts';
import { missedScore, scoreProblem } from './scores.pure.ts';
import type { Counted, Facts, Overruled } from './standing.types.ts';

const verdictsOf = (facts: Facts, part: string): readonly PartVerdict[] =>
  seenOf(facts, part).verdicts.filter((each) => each.part === part && isSameVersion(each.version, facts.version));

const countedIn = (facts: Facts, part: string): readonly Counted[] =>
  onePerTicket(sinceSwitch(verdictsOf(facts, part), watchedFrom(facts, part)));

export function overruledSince(facts: Facts, part: string): readonly Overruled[] {
  const { since, fields = [] } = partOf(facts, part);
  const { keeps } = barOf(facts, part);
  if (since === undefined || keeps === undefined) return [];
  const counted = countedIn(facts, part);
  const each = fields.length === 0 ? [undefined] : fields;
  return each.map((field) => overruledOfLast(counted, keeps, field));
}

function overruledTooOften(facts: Facts, part: string): string | undefined {
  if (seenOf(facts, part).unread !== undefined) return undefined;
  const found = overruledSince(facts, part).find(({ overruled, allowed }) => overruled > allowed);
  if (found === undefined) return undefined;
  const { field = part, overruled, of, allowed } = found;
  return `${field}: ${overruled} of the last ${of} decisions were overruled since ${watchedFrom(facts, part)}, more than ${allowed}`;
}

function overruledOnce(facts: Facts, part: string): string | undefined {
  const found = countedIn(facts, part).find(({ verdict }) => verdict === 'overruled');
  if (found === undefined) return undefined;
  return `a decision on ticket ${found.ticket} was overruled since ${watchedFrom(facts, part)}`;
}

function missedSinceEarned(facts: Facts, part: string): string | undefined {
  const { score } = barOf(facts, part);
  if (scoreProblem(facts, score) !== undefined) return undefined;
  const earned = standingEarned(facts, part);
  return missedScore(facts, score, earned?.proof.score?.at ?? earned?.at);
}

export function fallOf(facts: Facts, part: string): string | undefined {
  const overruled = barOf(facts, part).keeps === undefined ? overruledOnce : overruledTooOften;
  const reversed = reversedMove(seenOf(facts, part).settled, watchedFrom(facts, part));
  return reversed ?? missedSinceEarned(facts, part) ?? overruled(facts, part);
}
