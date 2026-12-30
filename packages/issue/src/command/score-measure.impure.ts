import type { AbsolutePath } from '@hancrafted/kernel';
import { agentRunOf, caseRunAfter, hasAnswer, leftIn } from '../score/agent-run.pure.ts';
import { writeResult } from '../score/files.impure.ts';
import { createJevClassifier } from '../score/jev.impure.ts';
import { JEV_MODEL } from '../score/jev.pure.ts';
import { jevKey } from '../score/jev-key.impure.ts';
import { FAILURES_IN_A_ROW, runCases } from '../score/run.impure.ts';
import type { AgentRun, CaseRun, JevAnswers, JevRun, ScoreResult } from '../score/score.types.ts';
import { casesOf } from '../score/tally.pure.ts';
import { runTriage } from '../triage/run-triage.impure.ts';
import type { TriageRun } from '../triage/run-triage.types.ts';
import { LIMIT_MILLISECONDS } from '../triage/time-limit.pure.ts';
import type { ContinueArgs, NewRunArgs } from './args.types.ts';
import { claudeNotice } from './claude-notice.pure.ts';
import { printable } from './printable.pure.ts';
import { under } from './propose.impure.ts';
import type { Plan, ScoreRequest } from './score-command.types.ts';
import { scoreHarness } from './score-plan.impure.ts';

const OUTCOMES: Readonly<Record<AgentRun['kind'], string>> = {
  proposed: 'answered',
  refused: 'gave an answer that was refused',
  'run-failed': 'has no answer, the run itself failed',
};

export function say({ io }: Pick<ScoreRequest, 'io'>, text: string): void {
  io.err(`issue score: ${printable(text)}\n`);
}

function triageOf(request: ScoreRequest, { config, result }: Plan): TriageRun {
  const { ports, cwd } = request;
  const { agent, model, effort } = result;
  return {
    agentHarness: scoreHarness(request),
    assets: ports.assets,
    config,
    cwd,
    commit: result.codeAt,
    agent,
    model,
    timeoutMilliseconds: LIMIT_MILLISECONDS,
    ...(effort === null ? {} : { effort }),
  };
}

export function store(request: Pick<ScoreRequest, 'io' | 'ports'>, file: AbsolutePath, result: object): void {
  try {
    writeResult(request.ports.fs, file, result);
  } catch (error) {
    say(request, 'the result cannot be written, so no further case starts');
    throw error;
  }
}

export async function measured(request: ScoreRequest<NewRunArgs | ContinueArgs>, plan: Plan): Promise<ScoreResult> {
  const { selected } = plan.result;
  const results = new Map<string, CaseRun>(Object.entries(plan.result.results));
  const now = (): ScoreResult => {
    const result = { ...plan.result, results: Object.fromEntries(results) };
    return { ...result, complete: leftIn(result).length === 0 };
  };
  const keep = (id: string, run: AgentRun): void => {
    results.set(id, caseRunAfter(results.get(id), run));
    store(request, plan.file, now());
    const answered = selected.filter((each) => hasAnswer(results.get(each))).length;
    say(request, `${id} ${OUTCOMES[run.kind]} (${answered} of ${selected.length} have an answer)`);
  };
  const stopped = () => say(request, `${FAILURES_IN_A_ROW} runs failed in a row, so no further case starts`);
  const left = leftIn(plan.result);
  if (plan.result.agent === 'claude')
    say(request, claudeNotice(request.ports.fs.read(under(request.cwd, 'AGENTS.md'))));
  store(request, plan.file, now());
  const cases = plan.set.cases.filter((each) => left.includes(each.id));
  const triage = triageOf(request, plan);
  const attempt = async ({ id, ticket }: (typeof cases)[number]): Promise<AgentRun> => {
    const judged = await runTriage(triage, ticket);
    const { leftBehind } = judged.answer ?? {};
    if (leftBehind !== undefined) say(request, `${id}: a copy could not be removed: ${leftBehind}`);
    return agentRunOf(judged);
  };
  await runCases({ attempt, width: request.args.parallel, keep, stopped }, cases);
  return now();
}

const JEV_OUTCOMES: Readonly<Record<JevRun['kind'], string>> = {
  answered: 'Jev answered',
  refused: 'Jev gave an answer that was refused',
  'run-failed': 'Jev has no answer, the request itself failed',
};

function answersToKeep(
  before: JevAnswers | undefined,
  { model, config }: Pick<JevAnswers, 'model' | 'config'>,
): Map<string, JevRun> {
  if (before === undefined || before.model !== model || before.config !== config) return new Map();
  return new Map(Object.entries(before.answers).filter(([, { kind }]) => kind !== 'run-failed'));
}

export async function askedJev(request: ScoreRequest, plan: Plan): Promise<ScoreResult> {
  const { ports } = request;
  const { config, hashes, file } = plan;
  const { clock, machine, jev } = ports;
  if (jev === undefined) return plan.result;
  const asking = { at: new Date(clock.now()).toISOString(), model: JEV_MODEL, config: hashes.config };
  const answers = answersToKeep(plan.result.jev, asking);
  const now = (): ScoreResult => ({ ...plan.result, jev: { ...asking, answers: Object.fromEntries(answers) } });
  const left = casesOf(plan).filter((each) => !answers.has(each.id));
  if (left.length === 0) return now();
  const apiKey = await jevKey({ machine, jev }, request.cwd);
  const classifier = createJevClassifier({ fetch: jev.fetch, stopAfter: jev.stopAfter, apiKey, clock });
  let failedInARow = 0;
  for (const { id, ticket } of left) {
    const run = await classifier.classify(ticket, config.fields);
    answers.set(id, run);
    writeResult(ports.fs, file, now());
    say(request, `${id}: ${JEV_OUTCOMES[run.kind]}`);
    failedInARow = run.kind === 'run-failed' ? failedInARow + 1 : 0;
    if (failedInARow === FAILURES_IN_A_ROW) {
      say(request, `${FAILURES_IN_A_ROW} requests to Jev failed in a row, so no further case is asked`);
      break;
    }
  }
  return now();
}
