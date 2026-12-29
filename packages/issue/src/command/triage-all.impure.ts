import type { ExitCode, Io } from '@hancrafted/kernel';
import { basisOf, triagedBefore } from '../record/basis.pure.ts';
import type { Decision, DecisionKind, DecisionStore } from '../record/decision.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import { notWaiting } from '../triage/judge-run.pure.ts';
import type { AllArgs, TriageArgs } from './args.types.ts';
import type { Triage } from './issue-command.types.ts';
import { printTriaged, warnUnreadable } from './print-triaged.impure.ts';
import { skillText } from './propose.impure.ts';
import { printable } from './report.pure.ts';
import { triageTicket } from './triage-ticket.impure.ts';

const NO_ACCESS = 'its author has no write access';

type Counts = Record<DecisionKind, number>;

interface All extends Triage {
  readonly tracker: Tracker;
  readonly store: DecisionStore;
  readonly args: AllArgs;
  readonly io: Io;
}

interface Skip {
  readonly reason: string;
  readonly record: boolean;
}

interface Result {
  readonly kind: DecisionKind;
  readonly ran: boolean;
}

function skippedDecision(all: All, ticket: Ticket, reason: string): Decision {
  const { ports, config, args } = all;
  return {
    ...basisOf({ ...args, hash: ports.hash, config, skill: skillText(ports) }, ticket),
    time: new Date(ports.clock.now()).toISOString(),
    ticket: ticket.id,
    kind: 'skipped',
    write: args.write,
    steps: Object.fromEntries(Object.entries(config.parts).map(([name, part]) => [name, part.step])),
    reasons: [reason],
    refusedConnections: [],
    written: { labels: [] },
    milliseconds: 0,
  };
}

async function skipOf(all: All, ticket: Ticket): Promise<Skip | undefined> {
  const { ports, config, args, store, tracker } = all;
  if (notWaiting(ticket, config) !== undefined) return { reason: 'it is not waiting any more', record: false };
  const basis = basisOf({ ...args, hash: ports.hash, config, skill: skillText(ports) }, ticket);
  const wanted = { ...basis, ticket: ticket.id, write: args.write };
  if (!args.again && triagedBefore(store.read().decisions, wanted)) return { reason: 'already triaged', record: false };
  return (await tracker.mayWrite(ticket.author)) ? undefined : { reason: NO_ACCESS, record: true };
}

interface Said {
  readonly id: string;
  readonly kind: 'skipped' | 'failed';
  readonly reason: string;
}

function sayOf({ io, args }: All, { id, kind, reason }: Said): void {
  if (args.json) io.out(`${JSON.stringify({ ticket: id, [kind]: printable(reason) })}\n`);
  else io.out(`Ticket ${printable(id)}: ${kind}, ${printable(reason)}.\n\n`);
}

async function one(all: All, id: string): Promise<Result> {
  const startedAt = all.ports.clock.now();
  const ticket = await all.tracker.read(id);
  const skip = await skipOf(all, ticket);
  if (skip !== undefined) {
    if (skip.record) all.store.save(skippedDecision(all, ticket, skip.reason));
    sayOf(all, { id, kind: 'skipped', reason: skip.reason });
    return { kind: 'skipped', ran: false };
  }
  const args: TriageArgs = { ...all.args, ticket: id };
  const triaged = await triageTicket(all, { args, startedAt, ticket });
  printTriaged(all.io, args, triaged);
  return { kind: triaged.kind, ran: true };
}

async function oneOrFailed(all: All, id: string): Promise<Result> {
  try {
    return await one(all, id);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    sayOf(all, { id, kind: 'failed', reason });
    return { kind: 'failed', ran: false };
  }
}

function countText({ args, io }: All, counts: Counts): void {
  if (args.json) io.out(`${JSON.stringify({ counts })}\n`);
  else
    io.out(
      `Triaged ${counts.triaged}, skipped ${counts.skipped}, dropped ${counts.dropped}, failed ${counts.failed}.\n`,
    );
}

async function counted(all: All, ids: readonly string[]): Promise<Counts> {
  const counts: Counts = { triaged: 0, skipped: 0, dropped: 0, failed: 0 };
  let runs = 0;
  for (const id of ids) {
    if (runs === all.args.limit) break;
    const { kind, ran } = await oneOrFailed(all, id);
    counts[kind] += 1;
    runs += ran ? 1 : 0;
  }
  return counts;
}

export async function triageAll(all: All): Promise<ExitCode> {
  const { tracker, config, store, io } = all;
  warnUnreadable(io, store);
  const counts = await counted(all, await tracker.waiting(config.states[config.waiting]?.label ?? ''));
  countText(all, counts);
  return counts.failed === 0 ? 0 : 1;
}
