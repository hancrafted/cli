import type { PartConfig } from '../config/config.types.ts';
import { decidedMoves } from '../evidence/decided-moves.pure.ts';
import { secondOf, standsAsLeft, wholeSecond } from '../evidence/landing.pure.ts';
import { judgedOf } from '../record/history.pure.ts';
import type { PartVerdict, Version } from '../record/verdict.types.ts';
import { versionOf } from '../record/version.pure.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { Asked, Candidate, JudgedDecision } from './read-verdicts.types.ts';

const isSame = (left: Version, right: Version): boolean =>
  JSON.stringify(versionOf(left)) === JSON.stringify(versionOf(right));

function decisionsOf({ config, records }: Asked, ticket: string, part: string): readonly JudgedDecision[] {
  const { moves, fields = [] }: PartConfig = config.parts[part] ?? { step: 1 };
  if (moves !== undefined) return decidedMoves(records, ticket).filter(({ to }) => moves.includes(to));
  return judgedOf(records, ticket)
    .filter(({ proposal }) => fields.some((name) => proposal.fields[name] !== undefined))
    .map((decision) => ({ id: decision.id, time: decision.time, version: versionOf(decision) }));
}

const isSinceSwitch = ({ config }: Asked, part: string, { time }: JudgedDecision): boolean => {
  const since = config.parts[part]?.since;
  return since !== undefined && Date.parse(time) >= wholeSecond(since);
};

export const isMovePart = ({ config }: Asked, part: string): boolean => config.parts[part]?.moves !== undefined;

export function candidatesOf(asked: Asked): readonly Candidate[] {
  const { records, version, parts } = asked;
  const tickets = new Set([...records.decisions, ...records.intents].map(({ ticket }) => ticket));
  return [...tickets].flatMap((ticket) => {
    const own = parts.flatMap((part) =>
      decisionsOf(asked, ticket, part)
        .filter((each) => isSame(each.version, version))
        .map((each) => ({ part, decision: each })),
    );
    if (own.length === 0) return [];
    return [
      {
        ticket,
        decidedAt: Math.max(...own.map(({ decision }) => Date.parse(decision.time))),
        isLive: own.some(({ part, decision }) => isSinceSwitch(asked, part, decision)),
        isLiveMove: own.some(({ part, decision }) => isMovePart(asked, part) && isSinceSwitch(asked, part, decision)),
      },
    ];
  });
}

function couldHaveBeenActedOn(asked: Asked, part: string, state: TicketState): boolean {
  const [first, ...more] = decisionsOf(asked, state.id, part);
  if (first === undefined) return false;
  if (Date.parse(state.updatedAt) < secondOf(Date.parse(first.time))) return false;
  const { move } = first;
  return more.length > 0 || move === undefined || !standsAsLeft({ config: asked.config, move, ticket: state });
}

export const needsEvents = (asked: Asked, state: TicketState): boolean =>
  asked.parts.some((part) => isMovePart(asked, part) && couldHaveBeenActedOn(asked, part, state));

export const unreadVerdicts = (asked: Asked, ticket: string): readonly PartVerdict[] =>
  asked.parts.flatMap((part) =>
    decisionsOf(asked, ticket, part).map(({ id, time, version }) => ({
      decision: id,
      ticket,
      part,
      version,
      time,
      verdict: 'unknown' as const,
      unread: true as const,
    })),
  );
