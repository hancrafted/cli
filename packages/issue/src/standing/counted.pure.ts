import { wholeSecond } from '../evidence/landing.pure.ts';
import { LAG_OF_AN_EVENT } from '../ticket/lag.pure.ts';
import type { PartVerdict, Verdict } from '../record/verdict.types.ts';
import type { Counted, Overruled } from './standing.types.ts';

const EVERY_TIME = Number.NEGATIVE_INFINITY;

const UNKNOWN_TIME = Number.POSITIVE_INFINITY;

const decidedAt = ({ time }: PartVerdict): number => Date.parse(time);

const actedAt = (verdict: PartVerdict): number => verdict.actedAt ?? decidedAt(verdict);

const overruledBy = ({ actedAt: at = UNKNOWN_TIME }: PartVerdict): number => at;

const isOverruled = ({ verdict }: Pick<Counted, 'verdict'>): boolean => verdict === 'overruled';

const latestFirst = (left: Counted, right: Counted): number =>
  right.position - left.position || Number(isOverruled(right)) - Number(isOverruled(left));

function fieldsOf(verdicts: readonly PartVerdict[]): Counted['fields'] {
  const found = new Map<string, Verdict>();
  for (const { fields = {} } of verdicts) {
    for (const [name, verdict] of Object.entries(fields)) {
      if (found.get(name) !== 'overruled') found.set(name, verdict);
    }
  }
  return Object.fromEntries(found);
}

function countedTicket(ticket: string, verdicts: readonly PartVerdict[]): Counted {
  const byDecision = verdicts.toSorted((left, right) => decidedAt(left) - decidedAt(right));
  const overruled = byDecision.filter(isOverruled);
  const fields = fieldsOf(byDecision);
  const acts = { ticket, fields, overruledBy: Math.max(EVERY_TIME, ...overruled.map(overruledBy)) };
  if (overruled.length > 0) return { ...acts, position: Math.max(...overruled.map(actedAt)), verdict: 'overruled' };
  const newest = byDecision.at(-1);
  const position = newest === undefined ? EVERY_TIME : actedAt(newest);
  return { ...acts, position, verdict: newest?.verdict ?? 'unknown' };
}

export function onePerTicket(verdicts: readonly PartVerdict[]): readonly Counted[] {
  const byTicket = new Map<string, PartVerdict[]>();
  for (const verdict of verdicts) byTicket.set(verdict.ticket, [...(byTicket.get(verdict.ticket) ?? []), verdict]);
  return [...byTicket].map(([ticket, own]) => countedTicket(ticket, own)).toSorted(latestFirst);
}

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

export function confirmedInARow(counted: readonly Counted[]): readonly Counted[] {
  const end = counted.find(isOverruled)?.position ?? EVERY_TIME;
  return counted.filter(({ verdict, position }) => verdict === 'confirmed' && position > end + LAG_OF_AN_EVENT);
}

const isJudged = (verdict: Verdict | undefined): boolean => verdict === 'confirmed' || verdict === 'overruled';

interface Keeps {
  readonly of: number;
  readonly least: number;
}

function lastJudged(counted: readonly Counted[], { of }: Keeps, field?: string) {
  const verdictIn = (each: Counted) => (field === undefined ? each.verdict : each.fields[field]);
  const last = counted.filter((each) => isJudged(verdictIn(each))).slice(0, of);
  return { last, overruled: last.filter((each) => verdictIn(each) === 'overruled') };
}

export function overruledOfLast(counted: readonly Counted[], keeps: Keeps, field?: string): Overruled {
  const { last, overruled } = lastJudged(counted, keeps, field);
  const allowed = keeps.of - keeps.least;
  return { ...(field === undefined ? {} : { field }), overruled: overruled.length, of: last.length, allowed };
}

export const newestOverruled = (counted: readonly Counted[], keeps: Keeps, field?: string): number =>
  Math.max(EVERY_TIME, ...lastJudged(counted, keeps, field).overruled.map((each) => each.overruledBy));
