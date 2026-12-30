import { LAG_OF_AN_EVENT } from '../ticket/lag.pure.ts';
import type { PartVerdict } from '../record/verdict.types.ts';
import { confirmedInARow, onePerTicket } from './counted.pure.ts';
import type { Counted, Counting } from './standing.types.ts';

const EVERY_TIME = Number.NEGATIVE_INFINITY;

export const MOST_TICKETS = 100;

interface Wanted {
  readonly needed: number;
  readonly fell: number;
}

const confirmedAfter = (verdicts: readonly PartVerdict[], horizon: number): readonly Counted[] =>
  confirmedInARow(onePerTicket(verdicts)).filter(({ position }) => position > horizon + LAG_OF_AN_EVENT);

export function isRowDecided(verdicts: readonly PartVerdict[], needed: number, horizon: number): boolean {
  const isEnded = onePerTicket(verdicts).some(({ verdict, position }) => verdict === 'overruled' && position > horizon);
  return isEnded || confirmedAfter(verdicts, horizon).length >= needed;
}

export function rowOf(verdicts: readonly PartVerdict[], { needed, fell }: Wanted, horizon = EVERY_TIME): Counting {
  const confirmed = confirmedAfter(verdicts, horizon).filter(({ position }) => position > fell);
  const proving = confirmed.slice(0, needed);
  return {
    tickets: confirmed.map(({ ticket }) => ticket),
    from: Math.min(...proving.map(({ position }) => position)),
  };
}
