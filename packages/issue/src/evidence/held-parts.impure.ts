import type { TriageConfig } from '../config/config.types.ts';
import { reasonOf } from '../command/reason-of.pure.ts';
import type { Records } from '../record/decision.types.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import type { Held, OwnMove } from './move.types.ts';
import { ownMoves } from './own-moves.pure.ts';
import { reversalOf } from './reversal.pure.ts';

interface Asked {
  readonly config: TriageConfig;
  readonly records: Records;
  readonly tracker: Tracker;
  readonly part: string;
  readonly now: number;
}

async function overruledIn(asked: Asked, move: OwnMove, since: number): Promise<string | undefined> {
  const { tracker, config, now } = asked;
  try {
    const ticket = await tracker.read(move.ticket);
    const events = await tracker.events(move.ticket);
    const reversal = reversalOf({ config, move, ticket, events, now });
    if (reversal === undefined || reversal.at <= since) return undefined;
    return `ticket ${move.ticket}, which triage moved to ${move.to}, ${reversal.what}`;
  } catch (error) {
    return `ticket ${move.ticket}, which triage moved to ${move.to}, cannot be read: ${reasonOf(error)}`;
  }
}

export async function heldReason(asked: Asked): Promise<string | undefined> {
  const { config, records, part } = asked;
  const { moves = [], since } = config.parts[part] ?? {};
  if (since === undefined) return undefined;
  for (const move of ownMoves(records).filter(({ to }) => moves.includes(to))) {
    const overruled = await overruledIn(asked, move, Date.parse(since));
    if (overruled !== undefined) return `${part} behaves as on step 1, because ${overruled}`;
  }
  return undefined;
}

export async function heldParts(asked: Omit<Asked, 'part'>): Promise<Held> {
  const held: Record<string, string> = {};
  for (const part of Object.keys(asked.config.parts)) {
    const reason = await heldReason({ ...asked, part });
    if (reason !== undefined) held[part] = reason;
  }
  return held;
}
