import type { Decision, DecisionStore } from '../record/decision.types.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import type { Written } from '../triage/write.types.ts';
import { onThisMachine } from '../standing/on-this-machine.impure.ts';
import { versionOf } from '../record/version.pure.ts';
import { basisFor, decisionOf } from './decision.impure.ts';
import type { TicketStart, Triage, Triaged, Writes } from './issue-command.types.ts';
import { propose } from './propose.impure.ts';
import { reasonOf } from './reason-of.pure.ts';
import { tooLong } from '../triage/time-limit.pure.ts';
import { writeTriage } from './write-triage.impure.ts';
import { writtenText } from './written-text.pure.ts';

const NOTHING: Written = { labels: [] };

const failedWith = (reasons: readonly string[]): Writes => ({ kind: 'failed', reasons, written: NOTHING });

async function writesOf(triage: Triage, start: TicketStart & { readonly id: string }, outcome: Outcome) {
  const { ports, config, tracked } = triage;
  const { id, args, startedAt } = start;
  const spent = () => ports.clock.now() - startedAt;
  if (outcome.kind === 'failed') return failedWith(outcome.problems);
  const late = tooLong(spent());
  if (late !== undefined) return failedWith([late]);
  const { reading, proposal, finding } = outcome;
  if (!args.write || tracked === undefined || reading === undefined)
    return { kind: 'triaged', reasons: [], written: NOTHING } satisfies Writes;
  const { agent, model = null } = args;
  const now = () => ports.clock.now();
  const names = ports.machine.names();
  const wait = (milliseconds: number) => ports.clock.sleep(milliseconds);
  const version = versionOf(basisFor(triage, args));
  const decided = { config, reading, proposal, finding, id, agent, model, version, hash: ports.hash };
  const machine = () => onThisMachine({ ports, config, cwd: triage.cwd });
  return writeTriage({ ...tracked, ...decided, names, onThisMachine: machine, now, spent, wait });
}

function saved(store: DecisionStore, decision: Decision, triaged: Triaged): Triaged {
  try {
    store.save(decision);
    return triaged;
  } catch (error) {
    const reason = `the decision is not recorded: ${reasonOf(error)}. ${writtenText(triaged)}`;
    return { ...triaged, kind: 'failed', reasons: [...triaged.reasons, reason] };
  }
}

export async function triageTicket(triage: Triage, start: TicketStart): Promise<Triaged> {
  const { ports, tracked } = triage;
  const { args, startedAt } = start;
  const id = ports.machine.randomId();
  const spentMilliseconds = () => ports.clock.now() - startedAt;
  const outcome = await propose({ ...triage, ...start, spentMilliseconds });
  const writes = await writesOf(triage, { ...start, id }, outcome);
  const triaged = { ...writes, outcome };
  const { reading } = outcome;
  if (reading === undefined || tracked === undefined) return triaged;
  const decision = decisionOf(triage, { id, args, ticket: reading.ticket.id, startedAt, writes, reading, outcome });
  return saved(tracked.store, decision, triaged);
}
