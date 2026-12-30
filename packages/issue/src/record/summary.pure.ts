import { notesWithoutDecision, ownMoves } from '../evidence/own-moves.pure.ts';
import { reversalOf } from '../evidence/reversal.pure.ts';
import { ticketActs } from '../evidence/ticket-acts.pure.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { ProposedDecision } from './field-evidence.types.ts';
import { judgedOf } from './history.pure.ts';
import { labelsBefore, setLabelsOf } from './set-labels.pure.ts';
import type { DecisionSummary, NewestRun, TicketRead, TicketSummary } from './summary.types.ts';
import type { PartVerdict } from './verdict.types.ts';
import { ticketVerdicts } from './ticket-verdicts.pure.ts';

interface Given extends Omit<TicketRead, 'id'> {
  readonly run: NewestRun;
  readonly lookAt: boolean;
}

const valuesOf = ({ fields }: Proposal): Readonly<Record<string, readonly string[]>> =>
  Object.fromEntries(Object.entries(fields).map(([name, choices]) => [name, choices.map(({ value }) => value)]));

const evidenceOf = ({ finding }: ProposedDecision): DecisionSummary['evidence'] =>
  finding === undefined
    ? null
    : {
        state: finding.state,
        check: finding.check.result,
        exitCode: 'exitCode' in finding.check ? finding.check.exitCode : null,
        gone: finding.gone.result,
        unmet: finding.unmet,
      };

function overruledMoves({ config, records, run, ticket, events }: Given): readonly string[] {
  if (ticket === undefined || events === undefined) return [];
  const moves = ownMoves(records).filter((move) => move.ticket === run.ticket);
  const acts = ticketActs({ config, ticket, events, moves });
  return moves.flatMap((move) => {
    const reversal = reversalOf({ config, move, acts });
    return reversal === undefined ? [] : [`triage moved it to ${move.to}, and it ${reversal.what}`];
  });
}

function judgementOf(verdicts: readonly PartVerdict[], id: string): Pick<DecisionSummary, 'verdicts' | 'why'> {
  const own = verdicts.filter(({ decision }) => decision === id);
  return {
    verdicts: Object.fromEntries(own.map(({ part, verdict }) => [part, verdict])),
    why: Object.fromEntries(own.flatMap(({ part, why }) => (why === undefined ? [] : [[part, why]]))),
  };
}

export function ticketSummary(given: Given): TicketSummary {
  const { records, run, ticket, lookAt } = given;
  const { perhapsSet } = labelsBefore(setLabelsOf(records, run.ticket));
  const verdicts = ticketVerdicts({ ...given, id: run.ticket });
  return {
    ...run,
    labels: ticket?.labels ?? null,
    unknownLabels: perhapsSet.filter((label) => !hasLabel(ticket?.labels ?? [], label)),
    overruled: overruledMoves(given),
    lookAt,
    decisions: judgedOf(records, run.ticket).map((decision) => ({
      id: decision.id,
      time: decision.time,
      kind: decision.kind,
      proposal: valuesOf(decision.proposal),
      evidence: evidenceOf(decision),
      usage: decision.usage ?? null,
      milliseconds: decision.milliseconds,
      ...judgementOf(verdicts, decision.id),
    })),
    unfinishedMoves: notesWithoutDecision(records)
      .filter(({ ticket: on }) => on === run.ticket)
      .map(({ id, time, move }) => ({ id, time, state: move.to, ...judgementOf(verdicts, id) })),
  };
}
