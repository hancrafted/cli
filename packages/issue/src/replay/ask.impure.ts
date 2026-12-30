import type { AgentAnswer } from '@hancrafted/kernel';
import { reasonOf } from '../command/reason-of.pure.ts';
import { askAgent, judgeAnswer } from '../evidence/investigate.impure.ts';
import type { EndedAnswer } from '../evidence/investigate.types.ts';
import { measuredIn, runFailed } from '../score/agent-run.pure.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { answerObject } from '../triage/judge-run.pure.ts';
import { LIMIT_MINUTES } from '../triage/time-limit.pure.ts';
import { cloneOf } from './clones.impure.ts';
import { closeCopy, commitOf, openCopy } from './copy.impure.ts';
import { NOT_YET } from './grade.pure.ts';
import type { AnsweredRun, ProposedRun, ReplayRun } from './replay-result.types.ts';
import type { RunAsked, Opened, Replaying } from './replay-run.types.ts';
import type { PlannedRun } from './runs.types.ts';
import { waitingLabelOf } from './waiting-label.pure.ts';

const ticketOf = ({ config }: Replaying, { case: { id, ticket } }: PlannedRun): Ticket => ({
  ...ticket,
  id,
  labels: [waitingLabelOf(config)],
  open: true,
  author: 'maintainer',
  updatedAt: '',
  comments: [],
  ownComments: { count: 0 },
});

const endedOf = ({ output, exitCode, stderr, timedOut, modelAnswered, failure }: AgentAnswer): EndedAnswer => ({
  output,
  exitCode,
  stderr,
  timedOut,
  ...(modelAnswered === undefined ? {} : { modelAnswered }),
  ...(failure === undefined ? {} : { failure }),
});

function runOf(answered: AgentAnswer): ReplayRun {
  const answer = endedOf(answered);
  const read = answerObject({ answer, limitMinutes: LIMIT_MINUTES });
  const measured = measuredIn(answered);
  if (read.kind === 'read') return { kind: 'answered', answer, ...measured };
  return { kind: runFailed(answer) ? 'run-failed' : 'refused', problems: read.problems, answer, ...measured };
}

type Ready = Extract<Opened, { readonly kind: 'ready' }>;

const askingOf = ({ ports, harness, config, agent, model, effort }: Replaying, { milliseconds }: Ready) => ({
  agentHarness: harness,
  assets: ports.assets,
  config,
  agent,
  ...(model === null ? {} : { model }),
  ...(effort === null ? {} : { effort }),
  spentMilliseconds: () => milliseconds,
});

async function answerIn(replaying: Replaying, { planned, store }: RunAsked, opened: Ready): Promise<ReplayRun> {
  const { note } = replaying;
  let early: ReplayRun | undefined;
  const ended = (answer: AgentAnswer): void => {
    early = runOf(answer);
    try {
      store(early);
    } catch (error) {
      note(planned.id, `the answer is stored once more after the copy is removed: ${reasonOf(error)}`);
    }
  };
  try {
    const asking = { ...askingOf(replaying, opened), ended };
    const answer = await askAgent(asking, opened.prepared, ticketOf(replaying, planned));
    if (answer.leftBehind !== undefined) note(planned.id, `a copy could not be removed: ${answer.leftBehind}`);
    return runOf(answer);
  } catch (error) {
    if (early === undefined) return { kind: 'run-failed', problems: [`run the agent: ${reasonOf(error)}`] };
    note(planned.id, `after the answer: ${reasonOf(error)}`);
    return early;
  }
}

export async function askedRun(replaying: Replaying, asked: RunAsked): Promise<ReplayRun> {
  const { planned, store } = asked;
  const opened = await openCopy(replaying, planned, planned.side);
  if (opened.kind === 'trouble') {
    return { kind: 'not-started', problems: [`prepare the copy: ${opened.problem}`] };
  }
  try {
    const run = await answerIn(replaying, asked, opened);
    store(run);
    return run;
  } finally {
    await closeCopy(replaying, planned, opened.prepared);
  }
}

const toGrade = ({ side }: PlannedRun, { check, gone }: ProposedRun['evidence']): Partial<ProposedRun> => ({
  ...('script' in check ? { check: { old: NOT_YET, new: NOT_YET } } : {}),
  ...(gone === undefined ? {} : { gone: { old: NOT_YET, ...(side === 'new' ? { new: NOT_YET } : {}) } }),
});

export async function judgedRun(replaying: Replaying, planned: PlannedRun, run: AnsweredRun): Promise<ReplayRun> {
  const { ports, config, clones } = replaying;
  const { answer, kind: _kind, problems: _problems, ...measured } = run;
  const judging = { proc: ports.proc, machine: ports.machine, config, cwd: cloneOf(clones, planned.case.repository) };
  const ticket = ticketOf(replaying, planned);
  try {
    const offer = await judgeAnswer(judging, { answer, ticket, commit: commitOf(planned, planned.side) });
    if (offer.kind === 'failed') return { kind: 'refused', problems: offer.problems, answer, ...measured };
    const { proposal, evidence } = offer;
    return { kind: 'proposed', proposal, evidence, ...toGrade(planned, evidence), ...measured };
  } catch (error) {
    return { ...run, problems: [`judge the answer: ${reasonOf(error)}`] };
  }
}
