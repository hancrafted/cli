import { LAG_OF_AN_EVENT } from './lag.pure.ts';
import type { Kept, ReadAt, ReaderPorts, TicketReader } from './reader.types.ts';
import { readSkillActs } from './skill-acts.impure.ts';
import type { TicketState } from './ticket.types.ts';

const CALLS_FOR_A_LIST = 1;

const CALLS_FOR_A_TICKET = 1;

const CALLS_FOR_EVENTS = 2;

const CALLS_FOR_A_PERMISSION = 1;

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

interface Asked<Item extends ReadAt> {
  readonly kept: Kept<Item>;
  readonly calls: number;
  readonly ask: (id: string) => Promise<Omit<Item, 'updatedAt'>>;
}

function changedReader({ stateOf, isOver }: ReturnType<typeof stateReader>, spend: Spend) {
  let isReadingOn = false;
  const readOnce = <Item extends ReadAt>({ kept, calls, ask }: Asked<Item>) =>
    onceEach(async (id): Promise<Omit<Item, 'updatedAt'>> => {
      const state = await stateOf(id).catch(() => undefined);
      const before = kept.read(id);
      if (before !== undefined && before.updatedAt === state?.updatedAt) return before;
      spend(id, calls);
      const willStay = state !== undefined && isOver(state);
      const read = await ask(id);
      if (!willStay) return read;
      kept.save(id, { ...read, updatedAt: state.updatedAt } as Item);
      isReadingOn = true;
      return read;
    });
  return { readOnce, isReadingOn: () => isReadingOn };
}

const askSkillActs = (tracker: ReaderPorts['tracker'], spend: Spend) => async (id: string) => {
  const { comments } = await tracker.read(id);
  const mayWrite = onceEach((author) => {
    spend(id, CALLS_FOR_A_PERMISSION);
    return tracker.mayWrite(author);
  });
  return { acts: await readSkillActs({ comments, mayWrite }) };
};

export function ticketReader({ tracker, kept, mostCalls = Number.POSITIVE_INFINITY }: ReaderPorts): TicketReader {
  const { left, spend } = spender(mostCalls);
  const states = stateReader(tracker, spend);
  const { readOnce, isReadingOn } = changedReader(states, spend);
  const askEvents = async (id: string) => ({ events: await tracker.eventsWithChanges(id) });
  const events = readOnce({ kept: kept.events, calls: CALLS_FOR_EVENTS, ask: askEvents });
  const skillActs = readOnce({ kept: kept.skillActs, calls: CALLS_FOR_A_TICKET, ask: askSkillActs(tracker, spend) });
  return {
    state: states.stateOf,
    events: async (id) => (await events(id)).events,
    skillActs: async (id) => (await skillActs(id)).acts,
    leftOver: () => [...left],
    stoppedBy: () => (isReadingOn() ? 0 : states.notListed.size),
  };
}
