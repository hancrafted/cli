import type { AgentAnswer } from '@hancrafted/kernel';
import { modelAnswered } from '../triage/judge-run.pure.ts';
import type { JudgedRun } from '../triage/run-triage.types.ts';
import type {
  AgentRun,
  CaseRun,
  JevAnswers,
  JevRun,
  Measured,
  Ran,
  Results,
  ScoreResult,
  ScoreSet,
} from './score.types.ts';

const WITHOUT_ANSWER: readonly string[] = ['run-failed', 'not-started'];

type Ended = Pick<AgentAnswer, 'modelAnswered' | 'timedOut' | 'exitCode' | 'failure'>;

export function runFailed(answer: Ended | undefined): boolean {
  if (answer === undefined || modelAnswered(answer) === false) return true;
  return !answer.timedOut && (answer.exitCode !== 0 || answer.failure !== undefined);
}

export function measuredIn(answer: AgentAnswer | undefined): Measured {
  if (answer === undefined) return {};
  const { milliseconds, usage, models } = answer;
  return {
    milliseconds,
    ...(usage === undefined ? {} : { usage }),
    ...(models === undefined ? {} : { models }),
  };
}

export function agentRunOf({ judged, answer }: JudgedRun): AgentRun {
  const measured = measuredIn(answer);
  if (judged.kind === 'proposed') return { kind: 'proposed', proposal: judged.proposal, ...measured };
  return { kind: runFailed(answer) ? 'run-failed' : 'refused', problems: judged.problems, ...measured };
}

export const caseRunOf = <Run extends Ran = AgentRun>(
  { results }: { readonly results: Results<Run> },
  id: string,
): CaseRun<Run> | undefined => (Object.hasOwn(results, id) ? results[id] : undefined);

export const jevRunOf = ({ answers }: Pick<JevAnswers, 'answers'>, id: string): JevRun | undefined =>
  Object.hasOwn(answers, id) ? answers[id] : undefined;

export const hasAnswer = (run: CaseRun<Ran> | undefined): boolean =>
  run !== undefined && !WITHOUT_ANSWER.includes(run.agent.kind);

export function caseRunAfter<Run extends Ran>(before: CaseRun<Run> | undefined, agent: Run): CaseRun<Run> {
  return before === undefined ? { agent } : { agent, earlier: [...(before.earlier ?? []), before.agent] };
}

interface Selected {
  readonly selected: readonly string[];
  readonly results: Results<Ran>;
}

export const leftIn = (result: Selected): readonly string[] =>
  result.selected.filter((id) => !hasAnswer(caseRunOf(result, id)));

export const notRunIn = (result: Pick<ScoreResult, 'results'>, { cases }: Pick<ScoreSet, 'cases'>): readonly string[] =>
  cases.map(({ id }) => id).filter((id) => caseRunOf(result, id) === undefined);
