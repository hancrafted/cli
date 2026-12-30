import { reasonOf } from '../command/reason-of.pure.ts';
import { ticketVerdicts } from '../record/ticket-verdicts.pure.ts';
import type { PartVerdict } from '../record/verdict.types.ts';
import { candidatesOf, isMovePart, needsEvents, unreadVerdicts } from './candidates.pure.ts';
import { beforeSince, isRowDecided, onePerTicket } from './counted.pure.ts';
import type { Asked, Candidate, Known, VerdictsRead } from './read-verdicts.types.ts';

const SECOND = 1000;

async function stateOfTicket({ reader }: Asked, candidate: Candidate): Promise<Known> {
  try {
    return { ...candidate, state: await reader.state(candidate.ticket) };
  } catch (error) {
    return { ...candidate, problem: reasonOf(error) };
  }
}

async function verdictsOfTicket(asked: Asked, { ticket, state, problem, ...candidate }: Known): Promise<VerdictsRead> {
  const { config, records, reader, parts } = asked;
  const failed = (reason: string): VerdictsRead => ({
    verdicts: unreadVerdicts(asked, ticket),
    ...(candidate.isLive ? { unread: `ticket ${ticket}: ${reason}` } : {}),
  });
  if (state === undefined) return failed(problem ?? 'it cannot be read');
  try {
    const events = needsEvents(asked, state) ? await reader.events(ticket) : [];
    const all = ticketVerdicts({ config, records, id: ticket, ticket: state, events });
    return { verdicts: all.filter(({ part }) => parts.includes(part)) };
  } catch (error) {
    return failed(reasonOf(error));
  }
}

const openRows = ({ config, version, parts }: Asked, verdicts: readonly PartVerdict[], horizon: number): boolean =>
  parts.some((part) => {
    const { bar, since, moves } = config.parts[part] ?? {};
    const needed = bar?.confirmed;
    if (needed === undefined || moves === undefined) return false;
    const own = verdicts.filter(
      (each) => each.part === part && JSON.stringify(each.version) === JSON.stringify(version),
    );
    const windows = [own, ...(since === undefined ? [] : [beforeSince(own, since)])];
    return windows.some((window) => !isRowDecided(onePerTicket(window), needed, horizon));
  });

const changedAt = ({ state, decidedAt }: Known): number =>
  state === undefined ? decidedAt : Date.parse(state.updatedAt);

const partsThat = (asked: Asked, isMove: boolean): Asked => ({
  ...asked,
  parts: asked.parts.filter((part) => isMovePart(asked, part) === isMove),
});

export async function readVerdicts(asked: Asked): Promise<VerdictsRead> {
  const candidates = candidatesOf(asked);
  if (candidates.length === 0) return { verdicts: [] };
  const known = await Promise.all(candidates.map((candidate) => stateOfTicket(asked, candidate)));
  const isAtOnce = ({ isLiveMove, state }: Known): boolean =>
    isLiveMove || (state !== undefined && !needsEvents(asked, state));
  const later = known.filter((each) => !isAtOnce(each)).toSorted((left, right) => changedAt(right) - changedAt(left));
  const read = await Promise.all([
    ...known.filter(isAtOnce).map((each) => verdictsOfTicket(asked, each)),
    ...later.map((each) => verdictsOfTicket(partsThat(asked, false), each)),
  ]);
  const verdictsSoFar = () => read.flatMap(({ verdicts }) => verdicts);
  for (const each of later) {
    if (!openRows(asked, verdictsSoFar(), changedAt(each) + SECOND)) break;
    read.push(await verdictsOfTicket(partsThat(asked, true), { ...each, isLive: false }));
  }
  const unread = read.find((each) => each.unread !== undefined)?.unread;
  return { verdicts: verdictsSoFar(), ...(unread === undefined ? {} : { unread }) };
}
