import type { PartConfig, TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { Decision, Records } from './decision.types.ts';
import { fieldEvidence } from './field-evidence.pure.ts';
import type { History, Proposed } from './field-evidence.types.ts';
import { labelsBefore, setLabelsOf } from './set-labels.pure.ts';
import type { DecisionSummary, NewestRun, TicketSummary } from './summary.types.ts';
import type { Verdict } from './verdict.types.ts';
import { partVerdict, verdictOf } from './verdict.pure.ts';

interface Given {
  readonly config: TriageConfig;
  readonly records: Records;
  readonly run: NewestRun;
  readonly ticket?: Ticket;
}

type Judged = Decision & { readonly proposal: Proposal };

const isJudged = (decision: Decision): decision is Judged =>
  decision.proposal !== undefined && decision.kind !== 'dropped';

const valuesOf = ({ fields }: Proposal): Readonly<Record<string, readonly string[]>> =>
  Object.fromEntries(Object.entries(fields).map(([name, choices]) => [name, choices.map(({ value }) => value)]));

const proposedAt = ({ time, proposal }: Judged): Proposed => ({ at: Date.parse(time), proposal });

const unknownVerdict = ({ fields = [] }: PartConfig, { proposal }: Judged): Verdict | undefined =>
  fields.some((name) => (proposal.fields[name]?.length ?? 0) > 0) ? 'unknown' : undefined;

function knownVerdict({ fields = [] }: PartConfig, history: History): Verdict | undefined {
  return partVerdict(
    fields.map((name) => {
      const field = history.config.fields[name];
      return field === undefined ? undefined : verdictOf(fieldEvidence(history, { name, field }));
    }),
  );
}

function verdictsOf(
  { config, records, run, ticket }: Given,
  decision: Judged,
  earlier: readonly Judged[],
): DecisionSummary['verdicts'] {
  const set = setLabelsOf(records, run.ticket);
  const proposals = { earlier: earlier.map(proposedAt), current: proposedAt(decision) };
  const verdictOfPart = (part: PartConfig): Verdict | undefined =>
    ticket === undefined ? unknownVerdict(part, decision) : knownVerdict(part, { config, ticket, set, ...proposals });
  return Object.fromEntries(
    Object.entries(config.parts).flatMap(([name, part]) => {
      const verdict = verdictOfPart(part);
      return verdict === undefined ? [] : [[name, verdict] as const];
    }),
  );
}

export function ticketSummary(given: Given): TicketSummary {
  const { records, run, ticket } = given;
  const { perhapsSet } = labelsBefore(setLabelsOf(records, run.ticket));
  const judged = records.decisions.filter((decision) => decision.ticket === run.ticket).filter(isJudged);
  return {
    ...run,
    labels: ticket?.labels ?? null,
    unknownLabels: perhapsSet.filter((label) => !hasLabel(ticket?.labels ?? [], label)),
    decisions: judged.map((decision, index) => ({
      id: decision.id,
      time: decision.time,
      kind: decision.kind,
      proposal: valuesOf(decision.proposal),
      evidence: null,
      usage: decision.usage ?? null,
      milliseconds: decision.milliseconds,
      verdicts: verdictsOf(given, decision, judged.slice(0, index)),
    })),
  };
}
