import type { ExitCode, Io } from '@hancrafted/kernel';
import { basisOf, triagedBefore } from '../record/basis.pure.ts';
import type { DecisionKind } from '../record/decision.types.ts';
import { PullRequestError } from '../ticket/tracker-error.pure.ts';
import { notWaiting } from '../triage/judge-run.pure.ts';
import { privateReading } from '../triage/reading.pure.ts';
import type { Reading } from '../triage/reading.types.ts';
import { skillsSent } from '../evidence/skills-text.impure.ts';
import { severalStates } from '../triage/several-states.pure.ts';
import type { AllArgs } from './args.types.ts';
import { decisionOf } from './decision.impure.ts';
import type { Tracked, Triage } from './issue-command.types.ts';
import { printTriaged } from './print-triaged.impure.ts';
import { readingOf } from './read-permissions.impure.ts';
import { reasonOf } from './reason-of.pure.ts';
import { printable } from './printable.pure.ts';
import { triageTicket } from './triage-ticket.impure.ts';

const NO_ACCESS = 'its author has no write access';

const PULL_REQUEST = 'it is a pull request';

type Counts = Record<DecisionKind, number>;

interface All extends Triage {
  readonly tracked: Tracked;
  readonly args: AllArgs;
  readonly io: Io;
}

interface Started {
  readonly id: string;
  readonly startedAt: number;
}

interface Result {
  readonly kind: DecisionKind;
  readonly ran: boolean;
}

interface Undecided {
  readonly kind: 'skipped' | 'failed';
  readonly reason: string;
  readonly reading?: Reading;
}

function record(all: All, { id: ticket, startedAt }: Started, { kind, reason, reading }: Undecided): void {
  const { ports, args, tracked } = all;
  const writes = { kind, reasons: [reason], written: { labels: [] } };
  const id = ports.machine.randomId();
  tracked.store.save(decisionOf(all, { id, args, ticket, startedAt, writes, reading }));
}

function said({ io, args }: All, id: string, { kind, reason }: Undecided): Result {
  if (args.json) io.out(`${JSON.stringify({ ticket: id, [kind]: printable(reason) })}\n`);
  else io.out(`Ticket ${printable(id)}: ${kind}, ${printable(reason)}.\n\n`);
  return { kind, ran: false };
}

function wasTriaged({ ports, config, args, tracked }: All, { ticket, sent }: Reading): boolean {
  const basis = basisOf({ ...args, hash: ports.hash, config, skill: skillsSent(ports.assets, config) }, sent);
  return triagedBefore(tracked.store.read().decisions, { ...basis, ticket: ticket.id, write: args.write });
}

async function one(all: All, started: Started): Promise<Result> {
  const { config, args, io } = all;
  const { tracker } = all.tracked;
  const { id, startedAt } = started;
  const skipped = (reason: string): Result => said(all, id, { kind: 'skipped', reason });
  const ticket = await tracker.read(id);
  if (notWaiting(ticket, config) !== undefined) return skipped('it is not waiting any more');
  const several = severalStates(ticket, config);
  const left = several ?? ((await tracker.mayWrite(ticket.author)) ? undefined : NO_ACCESS);
  if (left !== undefined) {
    record(all, started, { kind: 'skipped', reason: left, reading: privateReading(ticket) });
    return skipped(left);
  }
  const reading = await readingOf(tracker, ticket);
  if (!args.again && wasTriaged(all, reading)) return skipped('already triaged');
  const triaged = await triageTicket(all, { args: { ...args, ticket: id }, startedAt, reading });
  printTriaged(io, { ...args, ticket: id }, triaged);
  return { kind: triaged.kind, ran: true };
}

function recordedReason(all: All, started: Started, reason: string): string {
  try {
    record(all, started, { kind: 'failed', reason });
    return reason;
  } catch (error) {
    return `${reason}; the failure is not recorded: ${reasonOf(error)}`;
  }
}

async function oneOrFailed(all: All, id: string): Promise<Result> {
  const started = { id, startedAt: all.ports.clock.now() };
  try {
    return await one(all, started);
  } catch (error) {
    if (error instanceof PullRequestError) return said(all, id, { kind: 'skipped', reason: PULL_REQUEST });
    return said(all, id, { kind: 'failed', reason: recordedReason(all, started, reasonOf(error)) });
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
  const { tracked, config } = all;
  const counts = await counted(all, await tracked.tracker.waiting(config.states[config.waiting]?.label ?? ''));
  countText(all, counts);
  return counts.failed === 0 ? 0 : 1;
}
