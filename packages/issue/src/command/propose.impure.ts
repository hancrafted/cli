import { isAbsolute, join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { fileTicketSource } from '../ticket/file-source.impure.ts';
import type { FileFormat } from '../ticket/ticket-file.types.ts';
import type { Ticket, TicketSource } from '../ticket/ticket.types.ts';
import { modelAnswered, notWaiting } from '../triage/judge-run.pure.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import { privateReading } from '../triage/reading.pure.ts';
import type { Reading } from '../triage/reading.types.ts';
import { runTriage } from '../triage/run-triage.impure.ts';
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

export const fileFormatOf = ({ ticketFile, states, waiting }: TriageConfig): FileFormat => ({
  mapping: ticketFile,
  waitingLabel: states[waiting]?.label ?? '',
});

const sourceOf = ({ ports, args, tracked, cwd, config }: TriageRequest): TicketSource =>
  tracked?.tracker ?? fileTicketSource(ports, under(cwd, args.tickets ?? ''), fileFormatOf(config));

async function waitingReading(request: TriageRequest): Promise<Reading> {
  const { args, config, tracked } = request;
  if (request.reading !== undefined) return request.reading;
  const ticket = await step('read the ticket', () => sourceOf(request).read(args.ticket));
  await step('check the ticket', () => {
    const problem = notWaiting(ticket, config);
    if (problem !== undefined) throw new Error(problem);
  });
  if (tracked === undefined) return privateReading(ticket);
  return step('check who may write', () => readingOf(tracked.tracker, ticket));
}

async function proposed({ ports, args, config, cwd, timeoutMilliseconds }: TriageRequest, sent: Ticket) {
  const { agentHarness, assets } = ports;
  const place = { cwd, commit: 'HEAD', timeoutMilliseconds: timeoutMilliseconds() };
  const { judged, answer } = await runTriage({ ...args, ...place, agentHarness, assets, config }, sent);
  return {
    ...judged,
    refusedConnections: answer?.refusedConnections ?? [],
    modelAnswered: modelAnswered(answer),
    usage: answer?.usage,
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
  return { ...(await proposed(request, reading.sent)), reading, title: reading.ticket.title };
}
