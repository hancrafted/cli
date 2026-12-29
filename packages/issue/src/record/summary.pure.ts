import type { PartConfig, TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { labelsOfChoices, labelsOfField, NONE } from '../triage/field-labels.pure.ts';
import { notWaiting } from '../triage/judge-run.pure.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import { labelsSetBefore } from './basis.pure.ts';
import type { Decision } from './decision.types.ts';
import type { TicketSummary } from './summary.types.ts';
import type { Verdict } from './verdict.types.ts';
import { partVerdict, verdictOf } from './verdict.pure.ts';

export function newestByTicket(decisions: readonly Decision[], since: number): readonly Decision[] {
  const newest = new Map(decisions.map((decision) => [decision.ticket, decision]));
  return [...newest.values()]
    .filter((decision) => Date.parse(decision.time) >= since)
    .sort((left, right) => Number(left.ticket) - Number(right.ticket));
}

interface Known {
  readonly config: TriageConfig;
  readonly proposal: Proposal;
  readonly ticket: Ticket;
  readonly set: readonly string[];
}

function fieldVerdict({ config, proposal, ticket, set }: Known, name: string): Verdict | undefined {
  const field = config.fields[name];
  const choices = proposal.fields[name];
  if (field === undefined || choices === undefined) return undefined;
  const type = config.fields.type;
  return verdictOf({
    proposed: labelsOfChoices(field, choices),
    none: choices.some(({ value }) => value === NONE),
    set: labelsOfField(field, set),
    present: labelsOfField(field, ticket.labels),
    left: notWaiting(ticket, config) !== undefined,
    typed: type === undefined || labelsOfField(type, ticket.labels).length > 0,
  });
}

const judged = (part: PartConfig, proposal: Proposal): boolean =>
  (part.fields ?? []).some((name) => (proposal.fields[name]?.length ?? 0) > 0);

function verdictsOf(
  config: TriageConfig,
  proposal: Proposal,
  verdict: (part: PartConfig) => Verdict | 'unknown' | undefined,
): TicketSummary['verdicts'] {
  const parts = Object.entries(config.parts).filter(([, part]) => judged(part, proposal));
  return Object.fromEntries(
    parts.flatMap(([name, part]) => {
      const found = verdict(part);
      return found === undefined ? [] : [[name, found] as const];
    }),
  );
}

interface Given {
  readonly config: TriageConfig;
  readonly decisions: readonly Decision[];
  readonly decision: Decision;
  readonly ticket?: Ticket;
}

const valuesOf = ({ fields }: Proposal): Readonly<Record<string, readonly string[]>> =>
  Object.fromEntries(Object.entries(fields).map(([name, choices]) => [name, choices.map(({ value }) => value)]));

export function ticketSummary({ config, decisions, decision, ticket }: Given): TicketSummary {
  const { proposal } = decision;
  const set = labelsSetBefore(decisions, decision.ticket);
  const verdict = (part: PartConfig) => {
    if (proposal === undefined) return undefined;
    if (ticket === undefined) return 'unknown';
    const known = { config, proposal, ticket, set };
    return partVerdict((part.fields ?? []).map((name) => fieldVerdict(known, name)));
  };
  return {
    ticket: decision.ticket,
    time: decision.time,
    kind: decision.kind,
    reasons: decision.reasons,
    labels: ticket?.labels ?? null,
    proposal: proposal === undefined ? null : valuesOf(proposal),
    evidence: null,
    written: decision.written,
    usage: decision.usage ?? null,
    milliseconds: decision.milliseconds,
    verdicts: proposal === undefined ? {} : verdictsOf(config, proposal, verdict),
  };
}
