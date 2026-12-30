import type { TriageConfig } from '../config/config.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { LIMIT_MILLISECONDS } from '../triage/time-limit.pure.ts';
import type { Moved, MoveMade, MoveTarget } from './move.types.ts';

const SECOND = 1000;

const SAME_CLOSING = 2 * SECOND;

export const wholeSecond = (time: string): number => Math.floor(Date.parse(time) / SECOND) * SECOND;

export const stateLabel = ({ states }: TriageConfig, state: string): string => states[state]?.label ?? '';

const firstTime = ({ seenAt, at }: MoveTarget): number => wholeSecond(seenAt ?? at);

const lastTime = (move: MoveTarget): number => Math.max(firstTime(move), wholeSecond(move.at));

export const timeOfMove = (move: MoveMade): number =>
  move.landedAt === undefined ? lastTime(move) : wholeSecond(move.landedAt);

export const otherStatesOn = (config: TriageConfig, to: string, labels: readonly string[]): readonly string[] =>
  Object.keys(config.states)
    .filter((state) => state !== to)
    .map((state) => stateLabel(config, state))
    .filter((label) => label !== '' && hasLabel(labels, label));

export function isLanding(config: TriageConfig, { to }: MoveTarget, { kind, label = '' }: TicketEvent): boolean {
  if (config.states[to]?.closes !== undefined) return kind === 'closed';
  return kind === 'labeled' && hasLabel([stateLabel(config, to)], label);
}

export function landingOf({ config, move, events }: Pick<Moved, 'config' | 'move' | 'events'>): number | undefined {
  if (move.landedAt !== undefined) return Date.parse(move.landedAt);
  const landing = events.find(
    (event) =>
      isLanding(config, move, event) && event.at >= firstTime(move) && event.at <= lastTime(move) + LIMIT_MILLISECONDS,
  );
  return landing?.at ?? (move.made === true ? timeOfMove(move) : undefined);
}

function closingStands({ closedAs, closedAt }: TicketState, { landedAt }: MoveMade, closes: string): boolean {
  if (closedAs !== closes) return false;
  if (landedAt === undefined || closedAt === undefined) return true;
  return Math.abs(closedAt - Date.parse(landedAt)) <= SAME_CLOSING;
}

export function standsWhereLeft({ config, move, ticket }: Omit<Moved, 'events'>): boolean {
  const closes = config.states[move.to]?.closes;
  if (closes !== undefined) return !ticket.open && closingStands(ticket, move, closes);
  const labelled =
    hasLabel(ticket.labels, stateLabel(config, move.to)) && otherStatesOn(config, move.to, ticket.labels).length === 0;
  return labelled && (ticket.open || ticket.closedAs === 'completed');
}
