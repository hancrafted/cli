import { LAG_OF_AN_EVENT } from './lag.pure.ts';
import type { ReaderPorts, TicketReader } from './reader.types.ts';
import type { TicketState } from './ticket.types.ts';
import type { TicketEvent } from './tracker.types.ts';

const CALLS_FOR_A_LIST = 1;

const CALLS_FOR_A_TICKET = 1;

const CALLS_FOR_EVENTS = 2;

interface Listed {
  readonly states: ReadonlyMap<string, TicketState>;
  readonly newest: number;
}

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

async function list({ tracker }: ReaderPorts): Promise<Listed> {
  const all = await tracker.states();
  const newest = all.reduce((latest, { updatedAt }) => Math.max(latest, Date.parse(updatedAt)), 0);
  return { states: new Map(all.map((state) => [state.id, state])), newest };
}

export function ticketReader(ports: ReaderPorts): TicketReader {
  const { tracker, kept, mostCalls = Number.POSITIVE_INFINITY } = ports;
  const { left, spend } = spender(mostCalls);
  let listing: Promise<Listed> | undefined;
  const listed = () => (listing ??= list(ports));
  const listedState = async (id: string) => {
    const { states, newest } = await listed();
    const state = states.get(id);
    return state && { updatedAt: state.updatedAt, isOver: newest > Date.parse(state.updatedAt) + LAG_OF_AN_EVENT };
  };
  const readEvents = async (id: string): Promise<readonly TicketEvent[]> => {
    const state = await listedState(id).catch(() => undefined);
    const before = kept.read(id);
    if (before !== undefined && before.updatedAt === state?.updatedAt) return before.events;
    spend(id, CALLS_FOR_EVENTS);
    const events = await tracker.eventsWithChanges(id);
    if (state?.isOver === true) kept.save(id, { updatedAt: state.updatedAt, events });
    return events;
  };
  const readTicket = async (id: string): Promise<TicketState> => {
    spend(id, CALLS_FOR_A_TICKET);
    return tracker.read(id);
  };
  const ticketOnce = onceEach(readTicket);
  return {
    state: async (id) => (await listed()).states.get(id) ?? (await ticketOnce(id)),
    events: onceEach(readEvents),
    leftOver: () => [...left],
  };
}
