import { wholeSecond } from '../evidence/landing.pure.ts';
import type { Records } from '../record/decision.types.ts';
import { LAG_OF_AN_EVENT } from '../ticket/lag.pure.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';

interface OwnWrite {
  readonly labels: readonly string[];
  readonly from: number;
  readonly to: number;
}

function certainWrites({ decisions, intents }: Records, ticket: string): readonly OwnWrite[] {
  return decisions.flatMap(({ id, time, ticket: of, written: { labels } }) => {
    const begun = intents.filter((intent) => intent.id === id).map((intent) => wholeSecond(intent.time));
    if (of !== ticket || labels === 'unknown' || begun.length === 0) return [];
    return [{ labels, from: Math.min(...begun), to: Date.parse(time) + LAG_OF_AN_EVENT }];
  });
}

export function ownLabelEvents(
  records: Records,
  ticket: string,
  events: readonly TicketEvent[],
): ReadonlySet<TicketEvent> {
  const firstOf = (own: string, { from, to }: OwnWrite) =>
    events.find(({ kind, at, label = '' }) => kind === 'labeled' && hasLabel([own], label) && at >= from && at <= to);
  const found = certainWrites(records, ticket).flatMap((write) => write.labels.map((own) => firstOf(own, write)));
  return new Set(found.filter((event) => event !== undefined));
}
