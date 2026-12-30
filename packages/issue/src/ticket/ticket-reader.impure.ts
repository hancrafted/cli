import type { TicketReader } from './reader.types.ts';
import type { TicketState } from './ticket.types.ts';
import type { TicketEvent, Tracker } from './tracker.types.ts';

interface Kept {
  readonly updatedAt: string;
  readonly events: readonly TicketEvent[];
}

export function ticketReaders(tracker: Tracker): () => TicketReader {
  const kept = new Map<string, Kept>();
  return () => {
    let listing: Promise<ReadonlyMap<string, TicketState>> | undefined;
    const reading = new Map<string, Promise<readonly TicketEvent[]>>();
    const list = async () => new Map((await tracker.states()).map((state) => [state.id, state]));
    const listed = () => (listing ??= list());
    const hasPassed = async (updatedAt: string): Promise<boolean> =>
      [...(await listed()).values()].some((other) => Date.parse(other.updatedAt) > Date.parse(updatedAt));
    const read = async (id: string): Promise<readonly TicketEvent[]> => {
      const state = await listed().then(
        (states) => states.get(id),
        () => undefined,
      );
      const before = kept.get(id);
      if (state !== undefined && before?.updatedAt === state.updatedAt) return before.events;
      const events = await tracker.eventsWithChanges(id);
      if (state !== undefined && (await hasPassed(state.updatedAt))) kept.set(id, { ...state, events });
      return events;
    };
    return {
      state: async (id) => (await listed()).get(id) ?? (await tracker.read(id)),
      events(id) {
        const events = reading.get(id) ?? read(id);
        reading.set(id, events);
        return events;
      },
    };
  };
}
