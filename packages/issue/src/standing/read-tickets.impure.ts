import type { PartVerdict } from '../record/verdict.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { reasonOf } from '../command/reason-of.pure.ts';
import { LAG_OF_AN_EVENT } from '../ticket/lag.pure.ts';
import { ticketVerdicts } from '../record/ticket-verdicts.pure.ts';
import { needsEvents, ticketsDecided } from './candidates.pure.ts';
import { withLabelActs } from './label-acts.pure.ts';
import type { TicketsAsked, Known, RowAsked, VerdictsRead } from './read-tickets.types.ts';
import { isRowDecided, MOST_TICKETS, rowOf } from './row.pure.ts';
import { isSameVersion } from './same-version.pure.ts';
import type { Counting, Row } from './standing.types.ts';

const unreadTicket = (ticket: string, error: unknown): string => `ticket ${ticket} cannot be read: ${reasonOf(error)}`;

async function stateOf({ reader }: TicketsAsked, ticket: string): Promise<Known | string> {
  try {
    return { ticket, state: await reader.state(ticket) };
  } catch (error) {
    return unreadTicket(ticket, error);
  }
}

async function verdictsOf(asked: TicketsAsked, part: string, { ticket, state }: Known): Promise<VerdictsRead> {
  const { config, records, reader, version } = asked;
  try {
    const readWith = (events: readonly TicketEvent[]): readonly PartVerdict[] => {
      const all = ticketVerdicts({ config, records, id: ticket, ticket: state, events });
      const own = all.filter((each) => each.part === part && isSameVersion(each.version, version));
      return withLabelActs(config, own, events);
    };
    if (needsEvents(asked, part, state)) return { verdicts: readWith(await reader.events(ticket)) };
    const verdicts = readWith([]);
    const isTimeNeeded = asked.isActTimed === true && verdicts.some(({ verdict }) => verdict === 'overruled');
    return { verdicts: isTimeNeeded ? readWith(await reader.events(ticket)) : verdicts };
  } catch (error) {
    return { verdicts: [], unread: unreadTicket(ticket, error) };
  }
}

async function statesOf(asked: TicketsAsked, tickets: readonly string[]) {
  const read = await Promise.all(tickets.map((ticket) => stateOf(asked, ticket)));
  return {
    known: read.filter((each) => typeof each !== 'string'),
    unread: read.find((each) => typeof each === 'string'),
  };
}

export async function readSince(asked: TicketsAsked, part: string, since: string): Promise<VerdictsRead> {
  const { known, unread } = await statesOf(asked, ticketsDecided(asked, part, since));
  const read = await Promise.all(known.map((each) => verdictsOf(asked, part, each)));
  const problem = unread ?? read.find((each) => each.unread !== undefined)?.unread;
  return {
    verdicts: read.flatMap(({ verdicts }) => verdicts),
    ...(problem === undefined ? {} : { unread: problem }),
  };
}

const changedAt = ({ state }: Known): number => Date.parse(state.updatedAt);

const shownBy = (known: Known): number => changedAt(known) + LAG_OF_AN_EVENT;

const unknownRow = (unread: string): Row => ({ tickets: [], unread });

const counted = ({ tickets, from }: Counting): Row =>
  tickets.length === 0 ? { tickets } : { tickets, from: new Date(from).toISOString() };

export async function readRow(given: TicketsAsked, { part, ...wanted }: RowAsked): Promise<Row> {
  const asked = { ...given, fell: wanted.fell };
  const { known, unread } = await statesOf(asked, ticketsDecided(asked, part));
  if (unread !== undefined) return unknownRow(unread);
  const isAsked = ({ state }: Known) => needsEvents(asked, part, state);
  const atOnce = await Promise.all(known.filter((each) => !isAsked(each)).map((each) => verdictsOf(asked, part, each)));
  const verdicts = atOnce.flatMap((each) => each.verdicts);
  const newestFirst = known
    .filter((each) => isAsked(each) && shownBy(each) + LAG_OF_AN_EVENT > wanted.fell)
    .toSorted((left, right) => changedAt(right) - changedAt(left));
  for (const [index, each] of newestFirst.entries()) {
    const horizon = shownBy(each);
    if (isRowDecided(verdicts, wanted.needed, horizon)) return counted(rowOf(verdicts, wanted, horizon));
    if (index === MOST_TICKETS) return { ...counted(rowOf(verdicts, wanted, horizon)), isCutOff: true };
    const read = await verdictsOf(asked, part, each);
    if (read.unread !== undefined) return unknownRow(read.unread);
    verdicts.push(...read.verdicts);
  }
  return counted(rowOf(verdicts, wanted));
}
