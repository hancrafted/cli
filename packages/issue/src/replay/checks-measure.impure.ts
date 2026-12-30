import { claudeNotice } from '../command/claude-notice.pure.ts';
import { under } from '../command/propose.impure.ts';
import { say } from '../command/score-measure.impure.ts';
import { scoreHarness } from '../command/score-plan.impure.ts';
import { caseRunOf, leftIn } from '../score/agent-run.pure.ts';
import { FAILURES_IN_A_ROW, runCases } from '../score/run.impure.ts';
import { askedRun, judgedRun } from './ask.impure.ts';
import { checksBoard, tellRun } from './checks-board.impure.ts';
import type { ChecksBoard, ChecksPlan, ChecksRequest } from './checks-command.types.ts';
import { gradedRun } from './grade-run.impure.ts';
import { isPending, pendingIn } from './grade.pure.ts';
import { gradingLine } from './grading-line.impure.ts';
import { runWithNames } from './public-text.pure.ts';
import type { ContinueChecksArgs, NewChecksArgs } from './replay-args.types.ts';
import type { ReplayResult, ReplayRun } from './replay-result.types.ts';
import type { Replaying } from './replay-run.types.ts';
import { runsOf } from './runs.pure.ts';
import type { PlannedRun } from './runs.types.ts';

type Request = ChecksRequest<NewChecksArgs | ContinueChecksArgs>;

const NAMES_LOST = 'the names of this machine that were taken out of the stored text cannot be put back';

const counted = (count: number, one: string, more: string): string => `${count} ${count === 1 ? one : more}`;

function replayingOf(request: Request, { config, set, result }: ChecksPlan): Replaying {
  const { ports, args, cwd } = request;
  const { agent, model, effort } = result;
  return {
    ports,
    harness: scoreHarness(request),
    config,
    prepare: set.prepare,
    clones: under(cwd, args.clones),
    agent,
    model,
    effort,
    note: (id, text) => say(request, `${id}: ${text}`),
  };
}

function announce(request: Request, { result }: ChecksPlan): void {
  const runs = leftIn(result).length;
  const gradings = pendingIn(result).length;
  say(request, `${counted(runs, 'agent run', 'agent runs')} and ${counted(gradings, 'grading', 'gradings')} to do`);
  if (result.agent !== 'claude' || runs === 0) return;
  say(request, claudeNotice(request.ports.fs.read(under(request.cwd, 'AGENTS.md'))));
}

function tellPending(request: Request, result: ReplayResult): void {
  const count = pendingIn(result).length;
  if (count === 0) return;
  const stored = counted(count, 'answer is stored and not graded', 'answers are stored and not graded');
  say(request, `${stored}; --continue grades ${count === 1 ? 'it' : 'them'} without an agent`);
}

interface Grading {
  readonly request: Request;
  readonly plan: ChecksPlan;
  readonly replaying: Replaying;
  readonly board: ChecksBoard;
}

async function grade({ request, replaying, board }: Grading, planned: PlannedRun, run: ReplayRun): Promise<void> {
  if (run.kind !== 'proposed' || !isPending(run)) return;
  board.graded(planned.id, await gradedRun(replaying, planned, run));
  const waits = pendingIn(board.now()).includes(planned.id);
  say(request, `${planned.id}: the scripts are ${waits ? 'not graded, the report says why' : 'graded'}`);
}

async function gradeStored(grading: Grading, planned: PlannedRun): Promise<void> {
  const { request, plan, replaying, board } = grading;
  const stored = caseRunOf(plan.result, planned.id)?.agent;
  if (stored === undefined) return;
  if (stored.names === 'lost') return replaying.note(planned.id, NAMES_LOST);
  const run = runWithNames(stored, request.ports.machine.names());
  if (run.kind !== 'answered') return grade(grading, planned, run);
  const judged = await judgedRun(replaying, planned, run);
  board.graded(planned.id, judged);
  await grade(grading, planned, judged);
}

async function askAgents(grading: Grading, runs: readonly PlannedRun[]): Promise<void> {
  const { request, replaying, board } = grading;
  const line = gradingLine();
  const byId = new Map(runs.map((planned) => [planned.id, planned]));
  const attempt = async (planned: PlannedRun): Promise<ReplayRun> => {
    line.refuse();
    const run = await askedRun(replaying, { planned, store: (each) => board.asked(planned.id, each) });
    return run.kind === 'answered' ? judgedRun(replaying, planned, run) : run;
  };
  const keep = (id: string, run: ReplayRun): void => {
    board.asked(id, run);
    tellRun(request, board.now(), id);
    const planned = byId.get(id);
    if (planned !== undefined) line.add(() => grade(grading, planned, run));
  };
  const stopped = () => say(request, `${FAILURES_IN_A_ROW} runs failed in a row, so no further run starts`);
  try {
    await runCases({ attempt, width: request.args.parallel, keep, stopped }, runs);
  } finally {
    await line.end();
  }
}

export async function measuredChecks(request: Request, plan: ChecksPlan): Promise<ReplayResult> {
  const board = checksBoard(request, plan);
  const grading = { request, plan, board, replaying: replayingOf(request, plan) };
  const planned = runsOf(plan.set.cases);
  const [left, pending] = [leftIn(plan.result), pendingIn(plan.result)];
  announce(request, plan);
  board.write();
  for (const each of planned.filter(({ id }) => pending.includes(id))) await gradeStored(grading, each);
  await askAgents(
    grading,
    planned.filter(({ id }) => left.includes(id)),
  );
  tellPending(request, board.now());
  return board.now();
}
