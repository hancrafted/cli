import type { TicketReader } from './reader.types.ts';
import type { TicketState } from './ticket.types.ts';
import type { TicketEvent, Tracker } from './tracker.types.ts';

export function ticketReader(tracker: Tracker): TicketReader {
  let listing: Promise<ReadonlyMap<string, TicketState>> | undefined;
  const events = new Map<string, Promise<readonly TicketEvent[]>>();
  const listed = async () => new Map((await tracker.states()).map((state) => [state.id, state]));
  return {
    async state(id) {
      listing ??= listed();
      return (await listing).get(id) ?? (await tracker.read(id));
    },
    events(id) {
      const reading = events.get(id) ?? tracker.eventsWithChanges(id);
      events.set(id, reading);
      return reading;
    },
  };
}
