import { wholeSecond } from '../evidence/landing.pure.ts';
import type { PartVerdict, Verdict } from '../record/verdict.types.ts';
import type { Counted, Overruled } from './standing.types.ts';

const EVERY_TIME = Number.NEGATIVE_INFINITY;

const decidedAt = ({ time }: PartVerdict): number => Date.parse(time);

const actedAt = (verdict: PartVerdict): number => verdict.actedAt ?? decidedAt(verdict);

const latestFirst = <Item extends { readonly position: number }>(items: readonly Item[]): readonly Item[] =>
  items.toSorted((left, right) => right.position - left.position);

function fieldsOf(verdicts: readonly PartVerdict[]): Counted['fields'] {
  const found = new Map<string, Verdict>();
  for (const { fields = {} } of verdicts.toSorted((left, right) => decidedAt(left) - decidedAt(right))) {
    for (const [name, verdict] of Object.entries(fields)) {
      if (found.get(name) !== 'overruled') found.set(name, verdict);
    }
  }
  return Object.fromEntries(found);
}

function countedTicket(ticket: string, verdicts: readonly PartVerdict[]): Counted {
  const byDecision = verdicts.toSorted((left, right) => decidedAt(left) - decidedAt(right));
  const unread = byDecision.findLast((each) => each.unread === true);
  if (unread !== undefined) return { ticket, position: decidedAt(unread), verdict: 'unread', fields: {} };
  const overruled = byDecision.filter(({ verdict }) => verdict === 'overruled');
  const fields = fieldsOf(byDecision);
  if (overruled.length > 0)
    return { ticket, position: Math.max(...overruled.map(actedAt)), verdict: 'overruled', fields };
  const newest = byDecision.at(-1);
  return {
    ticket,
    position: newest === undefined ? EVERY_TIME : actedAt(newest),
    verdict: newest?.verdict ?? 'unknown',
    fields,
  };
}

export function onePerTicket(verdicts: readonly PartVerdict[]): readonly Counted[] {
  const tickets = [...new Set(verdicts.map(({ ticket }) => ticket))];
  return latestFirst(
    tickets.map((ticket) =>
      countedTicket(
        ticket,
        verdicts.filter((each) => each.ticket === ticket),
      ),
    ),
  );
}

export const beforeSince = (verdicts: readonly PartVerdict[], since: string): readonly PartVerdict[] => {
  const from = wholeSecond(since);
  return verdicts.filter((each) => decidedAt(each) < from && actedAt(each) < from);
};

const withoutOverruling = (verdict: PartVerdict): PartVerdict => ({
  ...verdict,
  verdict: 'open',
  fields: Object.fromEntries(
    Object.entries(verdict.fields ?? {}).map(([name, found]) => [name, found === 'overruled' ? 'open' : found]),
  ),
});

export function sinceSwitch(verdicts: readonly PartVerdict[], since: string): readonly PartVerdict[] {
  const from = wholeSecond(since);
  const overruledBefore = new Set(
    verdicts.filter((each) => decidedAt(each) < from && each.verdict === 'overruled').map(({ ticket }) => ticket),
  );
  return verdicts
    .filter((each) => decidedAt(each) >= from)
    .map((each) => (each.setLabels === false && overruledBefore.has(each.ticket) ? withoutOverruling(each) : each));
}

export function confirmedInARow(counted: readonly Counted[]): number {
  const end = counted.findIndex(({ verdict }) => verdict === 'overruled' || verdict === 'unread');
  return counted.slice(0, end === -1 ? counted.length : end).filter(({ verdict }) => verdict === 'confirmed').length;
}

export function isRowDecided(counted: readonly Counted[], needed: number, horizon: number): boolean {
  const known = counted.filter(({ position }) => position >= horizon);
  const isEnded = known.some(({ verdict }) => verdict === 'overruled' || verdict === 'unread');
  return isEnded || confirmedInARow(known) >= needed;
}

const isJudged = (verdict: Verdict | 'unread' | undefined): boolean =>
  verdict === 'confirmed' || verdict === 'overruled';

export function overruledOfLast(
  counted: readonly Counted[],
  { of, least }: { readonly of: number; readonly least: number },
  field?: string,
): Overruled {
  const verdictIn = (each: Counted) => (field === undefined ? each.verdict : each.fields[field]);
  const last = counted.filter((each) => isJudged(verdictIn(each))).slice(0, of);
  const overruled = last.filter((each) => verdictIn(each) === 'overruled').length;
  return { ...(field === undefined ? {} : { field }), overruled, of: last.length, allowed: of - least };
}
