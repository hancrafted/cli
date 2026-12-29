import { isAbsolute, join } from 'node:path';
import type { AbsolutePath, AgentTask, AssetId } from '@hancrafted/kernel';
import { fileTicketSource } from '../ticket/file-source.impure.ts';
import { githubTracker } from '../ticket/github-tracker.impure.ts';
import type { Ticket, TicketSource } from '../ticket/ticket.types.ts';
import { judgeRun, notWaiting } from '../triage/judge-run.pure.ts';
import { triageMessage } from '../triage/message.pure.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import type { IssuePorts, TriageRequest } from './issue-command.types.ts';

export const LIMIT_MINUTES = 10;

const SKILL_ASSET = 'packages/issue/assets/triage/SKILL.md' as AssetId;

export const skillText = ({ assets }: IssuePorts): string => assets.text(SKILL_ASSET);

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
  return githubTracker(ports, { repository: config.tracker?.repository ?? '', cwd });
}

async function waitingTicket(request: TriageRequest): Promise<Ticket> {
  const ticket = request.ticket ?? (await step('read the ticket', () => sourceOf(request).read(request.args.ticket)));
  await step('check the ticket', () => {
    const problem = notWaiting(ticket, request.config);
    if (problem !== undefined) throw new Error(problem);
  });
  return ticket;
}

function taskOf({ ports, args, config, cwd, timeoutMilliseconds }: TriageRequest, ticket: Ticket): AgentTask {
  const skill = skillText(ports);
  return {
    agent: args.agent,
    place: { kind: 'isolated', repository: cwd, commit: 'HEAD' },
    message: triageMessage({ skill, fields: config.fields, ticket }),
    timeoutMilliseconds,
    ...(args.model === undefined ? {} : { model: args.model }),
    ...(args.effort === undefined ? {} : { effort: args.effort }),
  };
}

async function proposed(request: TriageRequest, ticket: Ticket): Promise<Outcome> {
  const answer = await step('run the agent', () => request.ports.agentHarness.run(taskOf(request, ticket)));
  const judged = judgeRun({ answer, limitMinutes: LIMIT_MINUTES }, request.config, ticket);
  return { ...judged, refusedConnections: answer.refusedConnections ?? [], usage: answer.usage };
}

const failed = (error: unknown): Outcome => ({
  kind: 'failed',
  problems: [error instanceof Error ? error.message : String(error)],
  refusedConnections: [],
});

export async function propose(request: TriageRequest): Promise<Outcome> {
  let ticket: Ticket;
  try {
    ticket = await waitingTicket(request);
  } catch (error) {
    return failed(error);
  }
  const outcome = await proposed(request, ticket).catch(failed);
  return { ...outcome, ticket, title: ticket.title };
}
