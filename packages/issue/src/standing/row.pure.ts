import type { PartVerdict } from '../record/verdict.types.ts';
import { confirmedInARow, onePerTicket } from './counted.pure.ts';
import type { Counted, Counting } from './standing.types.ts';

const EVERY_TIME = Number.NEGATIVE_INFINITY;

export const MOST_TICKETS = 100;

interface Wanted {
  readonly needed: number;
  readonly fell: number;
}

const after = (verdicts: readonly PartVerdict[], time: number): readonly Counted[] =>
  onePerTicket(verdicts).filter(({ position }) => position > time);

export function isRowDecided(verdicts: readonly PartVerdict[], needed: number, horizon: number): boolean {
  const known = after(verdicts, horizon);
  return known.some(({ verdict }) => verdict === 'overruled') || confirmedInARow(known).length >= needed;
}

export function rowOf(verdicts: readonly PartVerdict[], { needed, fell }: Wanted, horizon = EVERY_TIME): Counting {
  const confirmed = confirmedInARow(after(verdicts, Math.max(fell, horizon)));
  const proving = confirmed.slice(0, needed);
  return {
    tickets: confirmed.map(({ ticket }) => ticket),
    from: Math.min(...proving.map(({ position }) => position)),
  };
}
