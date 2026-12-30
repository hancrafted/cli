import type { TriageConfig } from '../config/config.types.ts';
import type { Records } from '../record/decision.types.ts';
import { lastTime, wholeSecond } from './landing.pure.ts';
import type { Held, OwnMove, Settled } from './move.types.ts';
import { ownMoves } from './own-moves.pure.ts';

export function movesThatCount(config: TriageConfig, records: Records, part: string): readonly OwnMove[] {
  const { moves = [], since } = config.parts[part] ?? {};
  if (since === undefined) return [];
  return ownMoves(records).filter((move) => moves.includes(move.to) && lastTime(move) >= wholeSecond(since));
}

export function heldReason({ parts }: TriageConfig, part: string, settled: readonly Settled[]): string | undefined {
  const since = wholeSecond(parts[part]?.since ?? '');
  const found = settled.find(
    ({ landed = since, reversal, problem }) => landed >= since && (reversal !== undefined || problem !== undefined),
  );
  if (found === undefined) return undefined;
  const { move, reversal, problem = '' } = found;
  return `${part} behaves as on step 1, because ticket ${move.ticket}, which triage moved to ${move.to}, ${reversal?.what ?? problem}`;
}

export function heldParts(config: TriageConfig, records: Records, settled: readonly Settled[]): Held {
  const reasons = Object.keys(config.parts).flatMap((part) => {
    const counting = new Set(movesThatCount(config, records, part).map(({ id }) => id));
    const reason = heldReason(
      config,
      part,
      settled.filter(({ move }) => counting.has(move.id)),
    );
    return reason === undefined ? [] : [[part, reason] as const];
  });
  return Object.fromEntries(reasons);
}
