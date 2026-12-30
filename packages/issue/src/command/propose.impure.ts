import { isAbsolute, join } from 'node:path';
import type { AbsolutePath, AgentTask, AssetId } from '@hancrafted/kernel';
import { fileTicketSource } from '../ticket/file-source.impure.ts';
import type { Ticket, TicketSource } from '../ticket/ticket.types.ts';
import { judgeRun, notWaiting } from '../triage/judge-run.pure.ts';
import { triageMessage } from '../triage/message.pure.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import { privateReading } from '../triage/reading.pure.ts';
import type { Reading } from '../triage/reading.types.ts';
import type { IssuePorts, TriageRequest } from './issue-command.types.ts';
import { readingOf } from './read-permissions.impure.ts';
import { reasonOf } from './reason-of.pure.ts';
import { LIMIT_MINUTES } from './time-limit.pure.ts';

const SKILL_ASSET = 'packages/issue/assets/triage/SKILL.md' as AssetId;

export const skillText = ({ assets }: IssuePorts): string => assets.text(SKILL_ASSET);

export const under = (cwd: AbsolutePath, file: string): AbsolutePath =>
  (isAbsolute(file) ? file : join(cwd, file)) as AbsolutePath;

async function step<Result>(name: string, work: () => Result | Promise<Result>): Promise<Result> {
  try {
    return await work();
  } catch (error) {
    throw new Error(`${name}: ${reasonOf(error)}`, { cause: error });
  }
}

const sourceOf = ({ ports, args, tracked, cwd }: TriageRequest): TicketSource =>
  tracked?.tracker ?? fileTicketSource(ports, under(cwd, args.tickets ?? ''));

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

function taskOf({ ports, args, config, cwd, timeoutMilliseconds }: TriageRequest, ticket: Ticket): AgentTask {
  const skill = skillText(ports);
  return {
    agent: args.agent,
    place: { kind: 'isolated', repository: cwd, commit: 'HEAD' },
    message: triageMessage({ skill, fields: config.fields, ticket }),
    timeoutMilliseconds: timeoutMilliseconds(),
    ...(args.model === undefined ? {} : { model: args.model }),
    ...(args.effort === undefined ? {} : { effort: args.effort }),
  };
}

async function proposed(request: TriageRequest, sent: Ticket): Promise<Outcome> {
  const answer = await step('run the agent', () => request.ports.agentHarness.run(taskOf(request, sent)));
  const judged = judgeRun({ answer, limitMinutes: LIMIT_MINUTES }, request.config, sent);
  return { ...judged, refusedConnections: answer.refusedConnections ?? [], usage: answer.usage };
}

const failed = (error: unknown): Outcome => ({ kind: 'failed', problems: [reasonOf(error)], refusedConnections: [] });

export async function propose(request: TriageRequest): Promise<Outcome> {
  let reading: Reading;
  try {
    reading = await waitingReading(request);
  } catch (error) {
    return failed(error);
  }
  const outcome = await proposed(request, reading.sent).catch(failed);
  return { ...outcome, reading, title: reading.ticket.title };
}
