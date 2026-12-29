import { basisOf, labelsSetBefore } from '../record/basis.pure.ts';
import type { Decision } from '../record/decision.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { TriageArgs } from './args.types.ts';
import type { TicketStart, Triage, Triaged, Writes } from './issue-command.types.ts';
import { LIMIT_MINUTES, propose, skillText } from './propose.impure.ts';
import { TOO_LONG, writeTriage } from './write-triage.impure.ts';

const LIMIT_MILLISECONDS = LIMIT_MINUTES * 60_000;

const NOTHING: Writes['written'] = { labels: [] };

const failedWith = (reasons: readonly string[]): Writes => ({ kind: 'failed', reasons, written: NOTHING });

const overTime = ({ ports }: Triage, { startedAt }: TicketStart): boolean =>
  ports.clock.now() - startedAt > LIMIT_MILLISECONDS;

const UNWRITTEN: Writes = { kind: 'triaged', reasons: [], written: NOTHING };

interface Proposed {
  readonly ticket: Ticket;
  readonly proposal: Proposal;
}

function writable(triage: Triage, start: TicketStart, proposed: Proposed): Promise<Writes> | Writes {
  const { tracker, store, config } = triage;
  const { ticket, proposal } = proposed;
  const { write, agent, model = null } = start.args;
  if (!write || tracker === undefined) return UNWRITTEN;
  const setBefore = labelsSetBefore(store?.read().decisions ?? [], ticket.id);
  const limit = () => overTime(triage, start);
  return writeTriage({ tracker, config, ticket, proposal, setBefore, agent, model, overTime: limit });
}

async function writesOf(triage: Triage, start: TicketStart, outcome: Outcome): Promise<Writes> {
  if (outcome.kind === 'failed') return failedWith(outcome.problems);
  if (overTime(triage, start)) return failedWith([TOO_LONG]);
  const { ticket, proposal } = outcome;
  return ticket === undefined ? UNWRITTEN : writable(triage, start, { ticket, proposal });
}

interface Done {
  readonly start: TicketStart;
  readonly ticket: Ticket;
  readonly triaged: Triaged;
}

function decisionOf({ ports, config }: Triage, { start, ticket, triaged }: Done): Decision {
  const args: TriageArgs = start.args;
  const { outcome, kind, reasons, written } = triaged;
  return {
    ...basisOf({ ...args, hash: ports.hash, config, skill: skillText(ports) }, ticket),
    time: new Date(ports.clock.now()).toISOString(),
    ticket: ticket.id,
    kind,
    write: args.write,
    steps: Object.fromEntries(Object.entries(config.parts).map(([name, part]) => [name, part.step])),
    ...(outcome.kind === 'proposed' ? { proposal: outcome.proposal } : {}),
    reasons,
    refusedConnections: outcome.refusedConnections,
    written,
    milliseconds: ports.clock.now() - start.startedAt,
    ...(outcome.usage === undefined ? {} : { usage: outcome.usage }),
  };
}

export async function triageTicket(triage: Triage, start: TicketStart): Promise<Triaged> {
  const { ports, config, cwd, store } = triage;
  const spent = ports.clock.now() - start.startedAt;
  const outcome = await propose({
    ports,
    args: start.args,
    config,
    cwd,
    ticket: start.ticket,
    timeoutMilliseconds: Math.max(1, LIMIT_MILLISECONDS - spent),
  });
  const writes = await writesOf(triage, start, outcome);
  const triaged = { ...writes, outcome };
  if (outcome.ticket !== undefined) store?.save(decisionOf(triage, { start, ticket: outcome.ticket, triaged }));
  return triaged;
}
