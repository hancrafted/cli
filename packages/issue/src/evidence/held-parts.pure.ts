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

const landedSince = ({ parts }: TriageConfig, part: string, settled: readonly Settled[]): readonly Settled[] => {
  const since = wholeSecond(parts[part]?.since ?? '');
  return settled.filter(({ landed = since }) => landed >= since);
};

const told = ({ ticket, to }: OwnMove, what: string): string =>
  `ticket ${ticket}, which triage moved to ${to}, ${what}`;

export function reversedMove(config: TriageConfig, part: string, settled: readonly Settled[]): string | undefined {
  const found = landedSince(config, part, settled).find(({ reversal }) => reversal !== undefined);
  return found?.reversal === undefined ? undefined : told(found.move, found.reversal.what);
}

export function doubtfulMove(config: TriageConfig, part: string, settled: readonly Settled[]): string | undefined {
  const found = landedSince(config, part, settled).find(({ problem }) => problem !== undefined);
  return found?.problem === undefined ? undefined : told(found.move, found.problem);
}
