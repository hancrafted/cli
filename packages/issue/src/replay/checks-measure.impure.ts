import { claudeNotice } from '../command/claude-notice.pure.ts';
import { under } from '../command/propose.impure.ts';
import { say, store } from '../command/score-measure.impure.ts';
import { scoreHarness } from '../command/score-plan.impure.ts';
import { caseRunAfter, hasAnswer, leftIn } from '../score/agent-run.pure.ts';
import { FAILURES_IN_A_ROW, runCases } from '../score/run.impure.ts';
import type { CaseRun } from '../score/score.types.ts';
import type { ChecksPlan, ChecksRequest } from './checks-command.types.ts';
import { publicValues } from './public-text.pure.ts';
import type { ContinueChecksArgs, NewChecksArgs } from './replay-args.types.ts';
import type { ReplayResult, ReplayRun } from './replay-result.types.ts';
import { replayRun } from './replay-run.impure.ts';
import type { Replaying } from './replay-run.types.ts';
import { runsOf } from './runs.pure.ts';
import { takingTurns } from './turns.impure.ts';

type Request = ChecksRequest<NewChecksArgs | ContinueChecksArgs>;

const OUTCOMES: Readonly<Record<ReplayRun['kind'], string>> = {
  proposed: 'answered',
  refused: 'gave an answer that was refused',
  'run-failed': 'has no answer, the run itself failed',
};

function replayingOf(request: Request, { config, set, result }: ChecksPlan): Replaying {
  const { ports, args, cwd } = request;
  const { agent, model, effort } = result;
  return {
    ports,
    harness: scoreHarness(request),
    config,
    prepare: set.prepare,
    clones: under(cwd, args.clones),
    turns: takingTurns(),
    agent,
    model,
    effort,
  };
}

function announce(request: Request, { result }: ChecksPlan): void {
  const count = leftIn(result).length;
  say(request, `${count} agent ${count === 1 ? 'run' : 'runs'} to do`);
  if (result.agent !== 'claude') return;
  say(request, claudeNotice(request.ports.fs.read(under(request.cwd, 'AGENTS.md'))));
}

export async function measuredChecks(request: Request, plan: ChecksPlan): Promise<ReplayResult> {
  const { selected } = plan.result;
  const names = request.ports.machine.names();
  const results = new Map<string, CaseRun<ReplayRun>>(Object.entries(plan.result.results));
  const now = (): ReplayResult => {
    const result = { ...plan.result, results: Object.fromEntries(results) };
    return { ...result, complete: leftIn(result).length === 0 };
  };
  const keep = (id: string, run: ReplayRun): void => {
    results.set(id, caseRunAfter(results.get(id), publicValues(run, names)));
    store(request, plan.file, now());
    const answered = selected.filter((each) => hasAnswer(results.get(each))).length;
    say(request, `${id} ${OUTCOMES[run.kind]} (${answered} of ${selected.length} have an answer)`);
  };
  const stopped = () => say(request, `${FAILURES_IN_A_ROW} runs failed in a row, so no further run starts`);
  const left = new Set(leftIn(plan.result));
  announce(request, plan);
  store(request, plan.file, now());
  const replaying = replayingOf(request, plan);
  const attempt = (planned: Parameters<typeof replayRun>[1]) => replayRun(replaying, planned);
  const planned = runsOf(plan.set.cases).filter(({ id }) => left.has(id));
  await runCases({ attempt, width: request.args.parallel, keep, stopped }, planned);
  return now();
}
