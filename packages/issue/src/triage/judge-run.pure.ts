import type { AgentAnswer } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { lastJsonObject } from './answer.pure.ts';
import type { Judged } from './outcome.types.ts';
import { validateProposal } from './validate.pure.ts';

interface Run {
  readonly answer: AgentAnswer;
  readonly limitMinutes: number;
}

const failed = (problem: string): Judged => ({ kind: 'failed', problems: [problem] });

const withDetails = (problem: string, ...details: readonly (string | undefined)[]): string =>
  [problem, ...details.map((detail) => detail?.trim())].filter(Boolean).join(': ');

function runProblem({ timedOut, exitCode, failure, stderr }: AgentAnswer, limitMinutes: number): string | undefined {
  if (timedOut) return `the agent did not end within ${limitMinutes} minutes`;
  if (exitCode !== 0) return withDetails(`the agent ended with code ${exitCode}`, failure, stderr);
  return failure === undefined ? undefined : withDetails('the agent failed', failure, stderr);
}

export function judgeRun({ answer, limitMinutes }: Run, config: TriageConfig, ticket: Ticket): Judged {
  const problem = runProblem(answer, limitMinutes);
  if (problem !== undefined) return failed(`run the agent: ${problem}`);
  const object = lastJsonObject(answer.output);
  if (object === undefined) {
    return failed(withDetails('read the answer: the answer holds no JSON object', answer.stderr));
  }
  const validation = validateProposal(object, config, ticket);
  return validation.kind === 'accepted'
    ? { kind: 'proposed', proposal: validation.proposal }
    : { kind: 'failed', problems: validation.problems.map((problem) => `validate the proposal: ${problem}`) };
}

export function notWaiting({ id, open, labels }: Ticket, { waiting, states }: TriageConfig): string | undefined {
  if (!open) return `ticket ${id} is closed`;
  const label = states[waiting]?.label ?? '';
  const carried = labels.some((each) => each.toLowerCase() === label.toLowerCase());
  return carried ? undefined : `ticket ${id} is not waiting: it does not have the label ${JSON.stringify(label)}`;
}
