import { isAbsolute, join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { fileTicketSource } from '../ticket/file-source.impure.ts';
import { githubTicketSource } from '../ticket/github-source.impure.ts';
import type { Ticket, TicketSource } from '../ticket/ticket.types.ts';
import { notWaiting } from '../triage/judge-run.pure.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import { runTriage } from '../triage/run-triage.impure.ts';
import type { TriageRequest } from './issue-command.types.ts';

export const under = (cwd: AbsolutePath, file: string): AbsolutePath =>
  (isAbsolute(file) ? file : join(cwd, file)) as AbsolutePath;

async function step<Result>(name: string, work: () => Result | Promise<Result>): Promise<Result> {
  try {
    return await work();
  } catch (error) {
    throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

function sourceOf({ ports, args, config, cwd }: TriageRequest): TicketSource {
  if (args.tickets !== undefined) return fileTicketSource(ports, under(cwd, args.tickets));
  return githubTicketSource(ports, { repository: config.tracker?.repository ?? '', cwd });
}

async function waitingTicket(request: TriageRequest): Promise<Ticket> {
  const ticket = await step('read the ticket', () => sourceOf(request).read(request.args.ticket));
  await step('check the ticket', () => {
    const problem = notWaiting(ticket, request.config);
    if (problem !== undefined) throw new Error(problem);
  });
  return ticket;
}

async function proposed(request: TriageRequest): Promise<Outcome> {
  const ticket = await waitingTicket(request);
  const { ports, args, config, cwd } = request;
  const run = { ...args, agentHarness: ports.agentHarness, assets: ports.assets, config, cwd, commit: 'HEAD' };
  const { judged, answer } = await runTriage(run, ticket);
  return { ...judged, title: ticket.title, refusedConnections: answer?.refusedConnections ?? [] };
}

export async function propose(request: TriageRequest): Promise<Outcome> {
  try {
    return await proposed(request);
  } catch (error) {
    const problem = error instanceof Error ? error.message : String(error);
    return { kind: 'failed', problems: [problem], refusedConnections: [] };
  }
}
