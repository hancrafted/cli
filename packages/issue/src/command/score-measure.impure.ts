import type { AbsolutePath } from '@hancrafted/kernel';
import { caseRunAfter, hasAnswer, leftIn } from '../score/agent-run.pure.ts';
import { writeResult } from '../score/files.impure.ts';
import { createJevClassifier } from '../score/jev.impure.ts';
import { requestyKey } from '../score/requesty-key.pure.ts';
import { FAILURES_IN_A_ROW, runCases } from '../score/run.impure.ts';
import type { AgentRun, CaseRun, JevRun, ScoreResult } from '../score/score.types.ts';
import { casesOf } from '../score/tally.pure.ts';
import type { TriageRun } from '../triage/run-triage.types.ts';
import type { ContinueArgs, NewRunArgs } from './args.types.ts';
import { printable } from './printable.pure.ts';
import type { Plan, ScoreRequest } from './score-command.types.ts';
import { scoreHarness } from './score-plan.impure.ts';

const CLAUDE_NOTICE =
  'a run on Claude spends its weekly and its 5-hour limit; AGENTS.md allows a run on Claude only when the Maintainer asks for it';

const OUTCOMES: Readonly<Record<AgentRun['kind'], string>> = {
  proposed: 'answered',
  refused: 'gave an answer that was refused',
  'run-failed': 'has no answer, the run itself failed',
};

function say({ io }: ScoreRequest, text: string): void {
  io.err(`issue score: ${printable(text)}\n`);
}

function triageOf(request: ScoreRequest, { config, set, result }: Plan): TriageRun {
  const { ports, cwd } = request;
  const { agent, model, effort } = result;
  return {
    agentHarness: scoreHarness(request),
    assets: ports.assets,
    config,
    cwd,
    commit: set.codeAt,
    agent,
    model,
    ...(effort === null ? {} : { effort }),
  };
}

function store(request: ScoreRequest, file: AbsolutePath, result: ScoreResult): void {
  try {
    writeResult(request.ports.fs, file, result);
  } catch (error) {
    say(request, 'the result cannot be written, so no further case starts');
    throw error;
  }
}

export async function measured(request: ScoreRequest<NewRunArgs | ContinueArgs>, plan: Plan): Promise<ScoreResult> {
  const { selected } = plan.result;
  const results: Record<string, CaseRun> = { ...plan.result.results };
  const now = (): ScoreResult => {
    const result = { ...plan.result, results };
    return { ...result, complete: leftIn(result).length === 0 };
  };
  const keep = (id: string, run: AgentRun): void => {
    results[id] = caseRunAfter(results[id], run);
    store(request, plan.file, now());
    const answered = selected.filter((each) => hasAnswer(results[each])).length;
    say(request, `${id} ${OUTCOMES[run.kind]} (${answered} of ${selected.length} have an answer)`);
  };
  const stopped = () => say(request, `${FAILURES_IN_A_ROW} runs failed in a row, so no further case starts`);
  const left = leftIn(plan.result);
  if (plan.result.agent === 'claude') say(request, CLAUDE_NOTICE);
  store(request, plan.file, now());
  const cases = plan.set.cases.filter((each) => left.includes(each.id));
  await runCases({ triage: triageOf(request, plan), width: request.args.parallel, keep, stopped }, cases);
  return now();
}

export async function askedJev(request: ScoreRequest, plan: Plan): Promise<ScoreResult> {
  const { ports } = request;
  const { config, hashes, file } = plan;
  const { clock, machine, jev } = ports;
  if (jev === undefined) return plan.result;
  const classifier = createJevClassifier({
    fetch: jev.fetch,
    stopAfter: jev.stopAfter,
    apiKey: requestyKey(machine.variables) ?? '',
    clock,
  });
  const at = new Date(clock.now()).toISOString();
  const answers: Record<string, JevRun> = {};
  for (const { id, ticket } of casesOf(plan)) {
    answers[id] = await classifier.classify(ticket, config.fields);
    say(request, `${id}: Jev ${answers[id].labels === undefined ? 'gave no answer' : 'answered'}`);
  }
  const result = { ...plan.result, jev: { at, model: classifier.model, config: hashes.config, answers } };
  writeResult(ports.fs, file, result);
  return result;
}
