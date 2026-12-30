import type { TicketEvent } from '../ticket/tracker.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import type { Moved, OwnMove, Reversal } from './move.types.ts';

const NOT_PLANNED = 'not_planned';

const labelOf = ({ states }: Moved['config'], state: string): string => states[state]?.label ?? '';

const isClosing = ({ when }: OwnMove): boolean => when === 'solved' || when === 'gone';

function undoneByLabel({ config, move }: Moved, { kind, label = '' }: TicketEvent): string | undefined {
  if (kind === 'unlabeled') return hasLabel([labelOf(config, move.to)], label) ? `lost the label ${label}` : undefined;
  const others = Object.keys(config.states).filter((state) => state !== move.to);
  const state = others.find((each) => hasLabel([labelOf(config, each)], label));
  return kind === 'labeled' && state !== undefined ? `got the label ${label}` : undefined;
}

function undone(moved: Moved, event: TicketEvent): string | undefined {
  if (isClosing(moved.move)) return event.kind === 'reopened' ? 'was reopened' : undefined;
  if (event.kind === 'closed') return event.reason === NOT_PLANNED ? 'was closed as not planned' : undefined;
  return undoneByLabel(moved, event);
}

export function reversalOf(moved: Moved): Reversal | undefined {
  const { move, events, ticket, now } = moved;
  const since = Date.parse(move.at);
  const found = events
    .filter((event) => event.at >= since)
    .flatMap((event) => {
      const what = undone(moved, event);
      return what === undefined ? [] : [{ at: event.at, what }];
    })
    .at(-1);
  if (found !== undefined) return found;
  const openAgain = isClosing(move) && move.made === true && ticket.open;
  return openAgain ? { at: now, what: 'is open again' } : undefined;
}
