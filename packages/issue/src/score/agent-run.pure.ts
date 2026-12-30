import type { AgentAnswer } from '@hancrafted/kernel';
import { modelAnswered } from '../triage/judge-run.pure.ts';
import type { JudgedRun } from '../triage/run-triage.types.ts';
import type { AgentRun, CaseRun, JevAnswers, JevRun, Measured, ScoreResult, ScoreSet } from './score.types.ts';

function runFailed(answer: AgentAnswer | undefined): boolean {
  if (answer === undefined || modelAnswered(answer) === false) return true;
  return !answer.timedOut && (answer.exitCode !== 0 || answer.failure !== undefined);
}

function measuredIn(answer: AgentAnswer | undefined): Measured {
  if (answer === undefined) return {};
  const { milliseconds, usage } = answer;
  return usage === undefined ? { milliseconds } : { milliseconds, usage };
}

export function agentRunOf({ judged, answer }: JudgedRun): AgentRun {
  const measured = measuredIn(answer);
  if (judged.kind === 'proposed') return { kind: 'proposed', proposal: judged.proposal, ...measured };
  return { kind: runFailed(answer) ? 'run-failed' : 'refused', problems: judged.problems, ...measured };
}

type Results = Pick<ScoreResult, 'results'>;

export const caseRunOf = ({ results }: Results, id: string): CaseRun | undefined =>
  Object.hasOwn(results, id) ? results[id] : undefined;

export const jevRunOf = ({ answers }: Pick<JevAnswers, 'answers'>, id: string): JevRun | undefined =>
  Object.hasOwn(answers, id) ? answers[id] : undefined;

export const hasAnswer = (run: CaseRun | undefined): boolean => run !== undefined && run.agent.kind !== 'run-failed';

export function caseRunAfter(before: CaseRun | undefined, agent: AgentRun): CaseRun {
  return before === undefined ? { agent } : { agent, earlier: [...(before.earlier ?? []), before.agent] };
}

export const leftIn = (result: Pick<ScoreResult, 'selected' | 'results'>): readonly string[] =>
  result.selected.filter((id) => !hasAnswer(caseRunOf(result, id)));

export const notRunIn = (result: Results, { cases }: Pick<ScoreSet, 'cases'>): readonly string[] =>
  cases.map(({ id }) => id).filter((id) => caseRunOf(result, id) === undefined);
