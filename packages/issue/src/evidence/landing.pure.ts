import type { TriageConfig } from '../config/config.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { LIMIT_MILLISECONDS } from '../triage/time-limit.pure.ts';
import type { MoveMade, MoveTarget } from './move.types.ts';

const SECOND = 1000;

interface Left {
  readonly config: TriageConfig;
  readonly move: MoveMade;
  readonly ticket: TicketState;
}

export const secondOf = (milliseconds: number): number => Math.floor(milliseconds / SECOND) * SECOND;

export const wholeSecond = (time: string): number => secondOf(Date.parse(time));

export const stateLabel = ({ states }: TriageConfig, state: string): string => states[state]?.label ?? '';

export const firstTime = ({ seenAt, at }: MoveTarget): number => wholeSecond(seenAt ?? at);

export const timeOfMove = (move: MoveMade): number =>
  move.landedAt === undefined ? Math.max(firstTime(move), wholeSecond(move.at)) : wholeSecond(move.landedAt);

export const lastTime = (move: MoveMade): number =>
  move.made === true ? timeOfMove(move) : timeOfMove(move) + LIMIT_MILLISECONDS;

export const otherStatesOn = (config: TriageConfig, to: string, labels: readonly string[]): readonly string[] =>
  Object.keys(config.states)
    .filter((state) => state !== to)
    .map((state) => stateLabel(config, state))
    .filter((label) => label !== '' && hasLabel(labels, label));

export function isLanding(config: TriageConfig, to: string, { kind, label = '', reason }: TicketEvent): boolean {
  const closeAs = config.states[to]?.closeAs;
  if (closeAs !== undefined) return kind === 'closed' && reason === closeAs;
  return kind === 'labeled' && hasLabel([stateLabel(config, to)], label);
}

function hasStateOf({ config, move, ticket }: Left): boolean {
  const closeAs = config.states[move.to]?.closeAs;
  if (closeAs !== undefined) return !ticket.open && ticket.closedAs === closeAs;
  const others = otherStatesOn(config, move.to, ticket.labels);
  return ticket.open && others.length === 0 && hasLabel(ticket.labels, stateLabel(config, move.to));
}

export const standsAsLeft = (left: Left): boolean =>
  left.move.leftAt !== undefined &&
  Date.parse(left.ticket.updatedAt) <= Date.parse(left.move.leftAt) &&
  hasStateOf(left);
