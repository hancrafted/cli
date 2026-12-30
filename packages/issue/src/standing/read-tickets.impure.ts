import type { TriageConfig } from '../config/config.types.ts';
import { stateLabel } from '../evidence/landing.pure.ts';
import type { PartVerdict } from '../record/verdict.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { reasonOf } from '../command/reason-of.pure.ts';
import type { SkillActs } from '../ticket/skill-comment.types.ts';
import { LAG_OF_AN_EVENT } from '../ticket/lag.pure.ts';
import { ticketVerdicts } from '../record/ticket-verdicts.pure.ts';
import { needsEvents, ticketsDecided } from './candidates.pure.ts';
import { withLabelActs } from './label-acts.pure.ts';
import { ownLabelEvents } from './own-label-events.pure.ts';
import { partOf } from './part-of.pure.ts';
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

interface Seen {
  readonly events: readonly TicketEvent[];
  readonly skill?: SkillActs;
}

const stillWaiting = (config: TriageConfig, state: TicketState): TicketState => ({
  ...state,
  open: true,
  labels: [...state.labels, stateLabel(config, config.waiting)],
});

function verdictsSeen(asked: TicketsAsked, part: string, { ticket, state }: Known) {
  const { config, records, version } = asked;
  return ({ events, skill }: Seen): readonly PartVerdict[] => {
    const verdictsOn = (on: TicketState): readonly PartVerdict[] =>
      ticketVerdicts({ config, records, id: ticket, ticket: on, events, skill }).filter(
        (each) => each.part === part && isSameVersion(each.version, version),
      );
    const whileWaiting = verdictsOn(stillWaiting(config, state));
    return withLabelActs(config, verdictsOn(state), {
      events,
      own: ownLabelEvents(records, ticket, events),
      whileWaiting,
    });
  };
}

const saysOverruled = ({ verdict }: PartVerdict): boolean => verdict === 'overruled';

const saysAnything = ({ verdict, fields = {} }: PartVerdict): boolean =>
  [verdict, ...Object.values(fields)].some((each) => each === 'confirmed' || each === 'overruled');

const isActOfTheSkillPossible = (asked: TicketsAsked, part: string, verdicts: readonly PartVerdict[]): boolean =>
  partOf(asked, part).transitions === undefined && verdicts.some(saysAnything);

async function besideTheSkill(asked: TicketsAsked, part: string, known: Known) {
  const { ticket, state } = known;
  const verdictsWith = verdictsSeen(asked, part, known);
  const events = needsEvents(asked, part, state) ? await asked.reader.events(ticket) : undefined;
  const verdicts = verdictsWith({ events: events ?? [] });
  if (!isActOfTheSkillPossible(asked, part, verdicts)) return { verdicts, events, verdictsWith };
  const skill = await asked.reader.skillActs(ticket);
  return { verdicts: verdictsWith({ events: events ?? [], skill }), events, skill, verdictsWith };
}

async function readVerdicts(asked: TicketsAsked, part: string, known: Known): Promise<readonly PartVerdict[]> {
  const { verdicts, events, skill, verdictsWith } = await besideTheSkill(asked, part, known);
  const isTimeNeeded = events === undefined && asked.isActTimed === true && verdicts.some(saysOverruled);
  return isTimeNeeded ? verdictsWith({ events: await asked.reader.events(known.ticket), skill }) : verdicts;
}

async function verdictsOf(asked: TicketsAsked, part: string, known: Known): Promise<VerdictsRead> {
  try {
    return { verdicts: await readVerdicts(asked, part, known) };
  } catch (error) {
    return { verdicts: [], unread: unreadTicket(known.ticket, error) };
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
