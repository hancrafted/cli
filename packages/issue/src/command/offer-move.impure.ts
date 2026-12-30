import { movePlan, shownOnly } from '../evidence/move-plan.pure.ts';
import type { OfferedMove } from '../evidence/move.types.ts';
import { closedByTriage } from '../evidence/own-moves.pure.ts';
import { otherCode } from '../evidence/present-code.impure.ts';
import type { Records } from '../record/decision.types.ts';
import type { Write } from './write-triage.types.ts';

export async function offerMove(write: Write, records: Records): Promise<OfferedMove | undefined> {
  const { finding, config, tracker, reading } = write;
  if (finding === undefined) return undefined;
  const publishable = reading.reasonsMayBePublished;
  const strangers = !publishable || reading.leftOutComments > 0;
  const known = { closedBefore: closedByTriage(records, reading.ticket.id), unreadable: records.unreadable.length > 0 };
  const move = movePlan({ config, finding, strangers, ...known });
  const other = move.kind === 'move' ? await otherCode(tracker, finding.commit) : undefined;
  const shown = other === undefined ? move : shownOnly(finding.state, other);
  return { finding, move: shown, publishable, repository: tracker.repository };
}
