import { LAG_OF_AN_EVENT } from './lag.pure.ts';
import type { ReaderPorts, TicketReader } from './reader.types.ts';
import type { TicketState } from './ticket.types.ts';
import type { TicketEvent } from './tracker.types.ts';

const CALLS_FOR_A_LIST = 1;

const CALLS_FOR_A_TICKET = 1;

const CALLS_FOR_EVENTS = 2;

function spender(mostCalls: number) {
  const left = new Set<string>();
  let spent = CALLS_FOR_A_LIST;
  return {
    left,
    spend: (id: string, calls: number): void => {
      if (spent + calls > mostCalls) {
        left.add(id);
        throw new Error('it is left for the next run');
      }
      spent += calls;
    },
  };
}

function onceEach<Value>(read: (id: string) => Promise<Value>): (id: string) => Promise<Value> {
  const reading = new Map<string, Promise<Value>>();
  return (id) => {
    const value = reading.get(id) ?? read(id);
    reading.set(id, value);
    return value;
  };
}

function newestChange() {
  let newest = 0;
  return {
    saw: ({ updatedAt }: TicketState): void => void (newest = Math.max(newest, Date.parse(updatedAt))),
    isAfter: ({ updatedAt }: TicketState): boolean => newest > Date.parse(updatedAt) + LAG_OF_AN_EVENT,
  };
}

type Spend = ReturnType<typeof spender>['spend'];

function stateReader(tracker: ReaderPorts['tracker'], spend: Spend) {
  const change = newestChange();
  const notListed = new Set<string>();
  let listing: Promise<ReadonlyMap<string, TicketState>> | undefined;
  const list = async () => {
    const all = await tracker.states();
    all.forEach(change.saw);
    return new Map(all.map((state) => [state.id, state]));
  };
  const ticketOnce = onceEach(async (id) => {
    notListed.add(id);
    spend(id, CALLS_FOR_A_TICKET);
    const state = await tracker.read(id);
    change.saw(state);
    return state;
  });
  const stateOf = async (id: string) => (await (listing ??= list())).get(id) ?? (await ticketOnce(id));
  return { stateOf, notListed, isOver: change.isAfter };
}

export function ticketReader(ports: ReaderPorts): TicketReader {
  const { tracker, kept, mostCalls = Number.POSITIVE_INFINITY } = ports;
  const { left, spend } = spender(mostCalls);
  const { stateOf, notListed, isOver } = stateReader(tracker, spend);
  let isReadingOn = false;
  const readEvents = async (id: string): Promise<readonly TicketEvent[]> => {
    const state = await stateOf(id).catch(() => undefined);
    const before = kept.read(id);
    if (before !== undefined && before.updatedAt === state?.updatedAt) return before.events;
    spend(id, CALLS_FOR_EVENTS);
    const willStay = state !== undefined && isOver(state);
    const events = await tracker.eventsWithChanges(id);
    if (!willStay) return events;
    kept.save(id, { updatedAt: state.updatedAt, events });
    isReadingOn = true;
    return events;
  };
  return {
    state: stateOf,
    events: onceEach(readEvents),
    leftOver: () => [...left],
    stoppedBy: () => (isReadingOn ? 0 : notListed.size),
  };
}
