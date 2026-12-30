import type { AgentAnswer } from '@hancrafted/kernel';
import { modelAnswered } from '../triage/judge-run.pure.ts';
import type { JudgedRun } from '../triage/run-triage.types.ts';
import type { AgentRun, CaseRun, Measured, ScoreResult } from './score.types.ts';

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

export const hasAnswer = (run: CaseRun | undefined): boolean => run !== undefined && run.agent.kind !== 'run-failed';

export function caseRunAfter(before: CaseRun | undefined, agent: AgentRun): CaseRun {
  return before === undefined ? { agent } : { agent, earlier: [...(before.earlier ?? []), before.agent] };
}

export const leftIn = ({ selected, results }: ScoreResult): readonly string[] =>
  selected.filter((id) => !hasAnswer(results[id]));
