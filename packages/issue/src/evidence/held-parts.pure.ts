import type { TriageConfig } from '../config/config.types.ts';
import type { Records } from '../record/decision.types.ts';
import { lastTime, wholeSecond } from './landing.pure.ts';
import type { OwnMove, Settled } from './move.types.ts';
import { ownMoves } from './own-moves.pure.ts';

interface Given {
  readonly config: TriageConfig;
  readonly records: Records;
}

export function movesThatCount({ config, records }: Given, part: string, from: string): readonly OwnMove[] {
  const { transitions = [] } = config.parts[part] ?? {};
  return ownMoves(records).filter((move) => transitions.includes(move.to) && lastTime(move) >= wholeSecond(from));
}

const hasLandedSince = ({ landed }: Settled, time: string): boolean =>
  landed === undefined || landed >= wholeSecond(time);

const told = ({ ticket, to }: OwnMove, what: string): string =>
  `ticket ${ticket}, which triage moved to ${to}, ${what}`;

export function reversedMove(settled: readonly Settled[], from: string): string | undefined {
  const found = settled.find((each) => each.reversal !== undefined && hasLandedSince(each, from));
  return found?.reversal === undefined ? undefined : told(found.move, found.reversal.what);
}

export function doubtfulMove(settled: readonly Settled[], since: string): string | undefined {
  const found = settled.find((each) => each.problem !== undefined && hasLandedSince(each, since));
  return found?.problem === undefined ? undefined : told(found.move, found.problem);
}
