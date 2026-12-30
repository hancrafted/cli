import type { TriageConfig } from '../config/config.types.ts';
import type { Records } from '../record/decision.types.ts';
import { timeOfMove } from './landing.pure.ts';
import { partOfMove } from './move-plan.pure.ts';
import type { OwnMove, Settled } from './move.types.ts';
import { ownMoves } from './own-moves.pure.ts';

const EVERY = 5;

function readySince(config: TriageConfig, records: Records): readonly OwnMove[] {
  const ready = ownMoves(records).filter(({ guard, made }) => guard === 'ready' && made !== 'half');
  const newest = ready.flatMap(({ since }) => (since === undefined ? [] : [Date.parse(since)]));
  return ready.filter((move) => {
    const { since } = config.parts[partOfMove(config, move.to) ?? ''] ?? {};
    const from = since === undefined ? Math.max(...newest) : Date.parse(since);
    return timeOfMove(move) >= from;
  });
}

export const readyWithoutEnd = (config: TriageConfig, records: Records): readonly OwnMove[] =>
  readySince(config, records).filter(({ made }) => made === 'unknown');

export function ticketsToLookAt(
  config: TriageConfig,
  records: Records,
  settled: readonly Settled[],
): ReadonlySet<string> {
  const landed = new Set(settled.flatMap(({ move, landed: at }) => (at === undefined ? [] : [move.id])));
  const made = readySince(config, records).filter(({ made: how, id }) => how === true || landed.has(id));
  const tickets = [...new Set(made.map(({ ticket }) => ticket))];
  return new Set(tickets.filter((_, index) => index % EVERY === EVERY - 1));
}
