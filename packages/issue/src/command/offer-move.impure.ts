import { heldReason, movesThatCount } from '../evidence/held-parts.pure.ts';
import { movePlan, partOfMove, shownOnly } from '../evidence/move-plan.pure.ts';
import type { Offered } from '../evidence/move.types.ts';
import { closedByTriage } from '../evidence/own-moves.pure.ts';
import { otherCode } from '../evidence/present-code.impure.ts';
import { settledMoves } from '../evidence/settled-moves.impure.ts';
import type { Records } from '../record/decision.types.ts';
import type { Write } from './write-triage.types.ts';

async function heldOf({ config, tracker }: Write, records: Records, state: string): Promise<string | undefined> {
  const part = partOfMove(config, state);
  if (part === undefined || config.parts[part]?.step !== 2) return undefined;
  const moves = movesThatCount(config, records, part);
  return heldReason(config, part, await settledMoves({ config, tracker, records }, moves));
}

export async function offerMove(write: Write, records: Records): Promise<Offered | undefined> {
  const { finding, config, tracker, reading } = write;
  if (finding === undefined) return undefined;
  const publishable = reading.reasonsMayBePublished;
  const strangers = !publishable || reading.leftOutComments > 0;
  const known = { closedBefore: closedByTriage(records, reading.ticket.id), unreadable: records.unreadable.length > 0 };
  const held = await heldOf(write, records, finding.state);
  const move = movePlan({ config, finding, held, strangers, ...known });
  const other = move.kind === 'move' ? await otherCode(tracker, finding.commit) : undefined;
  const shown = other === undefined ? move : shownOnly(finding.state, other);
  return { finding, move: shown, publishable, repository: tracker.repository };
}
