import { isAbsolute, join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { asksForEvidence } from '../evidence/asks-for-evidence.pure.ts';
import { investigate } from '../evidence/investigate.impure.ts';
import { notWaitingInFile } from '../list/left-out.pure.ts';
import { fileTicketSource } from '../ticket/file-source.impure.ts';
import type { Ticket, TicketSource } from '../ticket/ticket.types.ts';
import { modelAnswered, notWaiting } from '../triage/judge-run.pure.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import { privateReading } from '../triage/reading.pure.ts';
import type { Reading } from '../triage/reading.types.ts';
import { runTriage } from '../triage/run-triage.impure.ts';
import { severalStates } from '../triage/several-states.pure.ts';
import { LIMIT_MILLISECONDS } from '../triage/time-limit.pure.ts';
import type { TriageRequest } from './issue-command.types.ts';
import { readingOf } from './read-permissions.impure.ts';
import { reasonOf } from './reason-of.pure.ts';

export const under = (cwd: AbsolutePath, file: string): AbsolutePath =>
  (isAbsolute(file) ? file : join(cwd, file)) as AbsolutePath;

async function step<Result>(name: string, work: () => Result | Promise<Result>): Promise<Result> {
  try {
    return await work();
  } catch (error) {
    throw new Error(`${name}: ${reasonOf(error)}`, { cause: error });
  }
}

const sourceOf = ({ ports, args, tracked, cwd, config }: TriageRequest): TicketSource =>
  tracked?.tracker ?? fileTicketSource(ports, under(cwd, args.tickets ?? ''), config.ticketFile);

async function waitingReading(request: TriageRequest): Promise<Reading> {
  const { args, config, tracked } = request;
  if (request.reading !== undefined) return request.reading;
  const ticket = await step('read the ticket', () => sourceOf(request).read(args.ticket));
  await step('check the ticket', () => {
    const problem =
      tracked === undefined
        ? notWaitingInFile(ticket, config)
        : (notWaiting(ticket, config) ?? severalStates(ticket, config));
    if (problem !== undefined) throw new Error(problem);
  });
  if (tracked === undefined) return privateReading(ticket);
  return step('check who may write', () => readingOf(tracked.tracker, ticket));
}

const timeLeft = (spent: number): number => Math.max(1, LIMIT_MILLISECONDS - spent);

async function judgedOf(request: TriageRequest, sent: Ticket) {
  const { ports, args, config, cwd, spentMilliseconds } = request;
  const { agentHarness, assets, checkWorkshop, proc } = ports;
  const run = { ...args, agentHarness, assets, config, cwd };
  if (!asksForEvidence(config))
    return runTriage({ ...run, commit: 'HEAD', timeoutMilliseconds: timeLeft(spentMilliseconds()) }, sent);
  return investigate(
    { ...run, checkWorkshop, proc, machine: ports.machine, clock: ports.clock, spentMilliseconds },
    sent,
  );
}

async function proposed(request: TriageRequest, { sent, ticket }: Reading) {
  const { judged, answer } = await judgedOf(request, { ...sent, labels: ticket.labels });
  return {
    ...judged,
    refusedConnections: answer?.refusedConnections ?? [],
    modelAnswered: modelAnswered(answer),
    usage: answer?.usage,
    ...(answer?.leftBehind === undefined ? {} : { leftBehind: answer.leftBehind }),
  };
}

const failed = (error: unknown): Outcome => ({ kind: 'failed', problems: [reasonOf(error)], refusedConnections: [] });

export async function propose(request: TriageRequest): Promise<Outcome> {
  let reading: Reading;
  try {
    reading = await waitingReading(request);
  } catch (error) {
    return failed(error);
  }
  return { ...(await proposed(request, reading)), reading, title: reading.ticket.title };
}
