import { reversedMove } from '../evidence/held-parts.pure.ts';
import type { PartVerdict } from '../record/verdict.types.ts';
import { onePerTicket, overruledOfLast, sinceSwitch } from './counted.pure.ts';
import { barOf, partOf, seenOf, sinceOf } from './part-of.pure.ts';
import { isSameVersion } from './same-version.pure.ts';
import { missedScore } from './scores.pure.ts';
import type { Counted, Facts, Overruled } from './standing.types.ts';

const verdictsOf = (facts: Facts, part: string): readonly PartVerdict[] =>
  seenOf(facts, part).verdicts.filter((each) => each.part === part && isSameVersion(each.version, facts.version));

const countedSince = (facts: Facts, part: string, since: string): readonly Counted[] =>
  onePerTicket(sinceSwitch(verdictsOf(facts, part), since));

export function overruledSince(facts: Facts, part: string): readonly Overruled[] {
  const { since, fields = [] } = partOf(facts, part);
  const { keeps } = barOf(facts, part);
  if (since === undefined || keeps === undefined) return [];
  const counted = countedSince(facts, part, since);
  const each = fields.length === 0 ? [undefined] : fields;
  return each.map((field) => overruledOfLast(counted, keeps, field));
}

function overruledTooOften(facts: Facts, part: string, since: string): string | undefined {
  if (seenOf(facts, part).unread !== undefined) return undefined;
  const found = overruledSince(facts, part).find(({ overruled, allowed }) => overruled > allowed);
  if (found === undefined) return undefined;
  const { field = part, overruled, of, allowed } = found;
  return `${field}: ${overruled} of the last ${of} decisions were overruled since ${since}, more than ${allowed}`;
}

function overruledOnce(facts: Facts, part: string, since: string): string | undefined {
  const found = countedSince(facts, part, since).find(({ verdict }) => verdict === 'overruled');
  return found === undefined ? undefined : `a decision on ticket ${found.ticket} was overruled since ${since}`;
}

function missedNow(facts: Facts, part: string): string | undefined {
  return facts.problems.length === 0 ? missedScore(facts, barOf(facts, part).score) : undefined;
}

export function fallOf(facts: Facts, part: string): string | undefined {
  const since = sinceOf(facts, part);
  const overruled = barOf(facts, part).keeps === undefined ? overruledOnce : overruledTooOften;
  const reversed = reversedMove(facts.config, part, seenOf(facts, part).settled);
  return reversed ?? missedNow(facts, part) ?? overruled(facts, part, since);
}
