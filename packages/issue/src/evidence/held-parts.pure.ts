import type { TriageConfig } from '../config/config.types.ts';
import type { Records } from '../record/decision.types.ts';
import { lastTime, wholeSecond } from './landing.pure.ts';
import type { OwnMove, Settled } from './move.types.ts';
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
  return `ticket ${move.ticket}, which triage moved to ${move.to}, ${reversal?.what ?? problem}`;
}
