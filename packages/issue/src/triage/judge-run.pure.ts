import type { AgentAnswer } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { EndedAnswer } from '../evidence/investigate.types.ts';
import type { TicketState, TicketText } from '../ticket/ticket.types.ts';
import { readAnswer } from './answer.pure.ts';
import type { Judged } from './outcome.types.ts';
import { validateProposal } from './validate.pure.ts';

const NO_OBJECT = 'read the answer: the answer holds no JSON object';

const UNCLOSED = 'read the answer: a brace, or a quotation mark in braces, is never closed';

interface Run {
  readonly answer: EndedAnswer;
  readonly limitMinutes: number;
}

type Failed = Extract<Judged, { readonly kind: 'failed' }>;

type AnswerObject = Failed | { readonly kind: 'read'; readonly object: unknown; readonly unclosed: boolean };

const failed = (problem: string): Failed => ({ kind: 'failed', problems: [problem] });

const withDetails = (problem: string, ...details: readonly (string | undefined)[]): string =>
  [problem, ...details.map((detail) => detail?.trim())].filter(Boolean).join(': ');

function runProblem({ timedOut, exitCode, failure, stderr }: EndedAnswer, limitMinutes: number): string | undefined {
  if (timedOut) return `the agent did not end within ${limitMinutes} minutes`;
  if (exitCode !== 0) return withDetails(`the agent ended with code ${exitCode}`, failure, stderr);
  return failure === undefined ? undefined : withDetails('the agent failed', failure, stderr);
}

export const modelAnswered = (answer: Pick<AgentAnswer, 'modelAnswered'> | undefined): boolean | undefined =>
  answer === undefined ? false : answer.modelAnswered;

export function answerObject({ answer, limitMinutes }: Run): AnswerObject {
  const problem = runProblem(answer, limitMinutes);
  if (problem !== undefined) return failed(`run the agent: ${problem}`);
  const { object, unclosed } = readAnswer(answer.output);
  if (object === undefined) return failed(withDetails(unclosed ? UNCLOSED : NO_OBJECT, answer.stderr));
  return { kind: 'read', object, unclosed };
}

export function refusedAnswer(problems: readonly string[], unclosed: boolean): Failed {
  const named = problems.map((problem) => `validate the proposal: ${problem}`);
  return { kind: 'failed', problems: unclosed ? [UNCLOSED, ...named] : named };
}

export function judgeRun(run: Run, config: TriageConfig, ticket: TicketText): Judged {
  const read = answerObject(run);
  if (read.kind === 'failed') return read;
  const validation = validateProposal(read.object, config, ticket);
  if (validation.kind === 'accepted') return { kind: 'proposed', proposal: validation.proposal };
  return refusedAnswer(validation.problems, read.unclosed);
}

export function notWaiting({ id, open, labels }: TicketState, { waiting, states }: TriageConfig): string | undefined {
  if (!open) return `ticket ${id} is closed`;
  const label = states[waiting]?.label ?? '';
  const carried = labels.some((each) => each.toLowerCase() === label.toLowerCase());
  return carried ? undefined : `ticket ${id} is not waiting: it does not have the label ${JSON.stringify(label)}`;
}
