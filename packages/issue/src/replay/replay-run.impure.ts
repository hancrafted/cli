import type { CheckWorkshop } from '@hancrafted/kernel';
import { investigate } from '../evidence/investigate.impure.ts';
import type { Finding } from '../evidence/finding.types.ts';
import { scriptResult } from '../evidence/script-result.pure.ts';
import { agentRunOf } from '../score/agent-run.pure.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { JudgedRun } from '../triage/run-triage.types.ts';
import { budgetWithoutWaiting, waitingTime } from './budget.impure.ts';
import { cloneOf } from './clones.impure.ts';
import { gradedOf } from './grade.pure.ts';
import type { Graded, Grading, ReplayRun, Side } from './replay-result.types.ts';
import type { ReplayCase } from './replay-set.types.ts';
import type { Replaying } from './replay-run.types.ts';
import type { PlannedRun } from './runs.types.ts';
import { guardedWorkshop } from './workshop.impure.ts';
import type { Budget } from './workshop.types.ts';

const WORDS = { holds: 'solved', doesNotHold: 'not solved' } as const;

const commitOf = ({ before, after }: ReplayCase, side: Side): string => (side === 'old' ? before : after);

function ticketOf({ config }: Replaying, { id, ticket }: ReplayCase): Ticket {
  const label = config.states[config.waiting]?.label ?? config.waiting;
  return {
    ...ticket,
    id,
    labels: [label],
    open: true,
    author: 'maintainer',
    updatedAt: '',
    comments: [],
    ownComments: { count: 0 },
  };
}

interface Run {
  readonly replaying: Replaying;
  readonly planned: PlannedRun;
  readonly workshop: CheckWorkshop;
}

type Name = 'check' | 'gone';

type Elsewhere = Partial<Record<Name, Graded>>;

async function otherSide(run: Run, scripts: Partial<Record<Name, string>>): Promise<Elsewhere> {
  const { replaying, planned, workshop } = run;
  const named = Object.entries(scripts) as [Name, string][];
  if (named.length === 0) return {};
  const { repository } = planned.case;
  const commit = commitOf(planned.case, planned.side === 'old' ? 'new' : 'old');
  try {
    const place = { repository: cloneOf(replaying.clones, repository), commit };
    const prepared = await workshop.prepare(place, replaying.prepare[repository] ?? []);
    try {
      const results: Elsewhere = {};
      for (const [name, script] of named) results[name] = gradedOf(scriptResult(await prepared.check(script), WORDS));
      return results;
    } finally {
      await prepared.close();
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return Object.fromEntries(named.map(([name]) => [name, { result: 'unusable', reasons: [reason] }]));
  }
}

function scriptsElsewhere(side: Side, { check, gone }: Finding['evidence']): Partial<Record<Name, string>> {
  return {
    ...('script' in check ? { check: check.script } : {}),
    ...(side === 'new' && gone !== undefined ? { gone: gone.script } : {}),
  };
}

function checkGraded(side: Side, { evidence, check }: Finding, there: Graded | undefined): Grading {
  if ('none' in evidence.check) return { none: evidence.check.none };
  if (there === undefined) return {};
  const here = gradedOf(check);
  const [old, changed] = side === 'old' ? [here, there] : [there, here];
  return { check: { ...evidence.check, old, new: changed } };
}

function goneGraded({ evidence }: Finding, old: Graded | undefined): Grading {
  if (evidence.gone === undefined || old === undefined) return {};
  const { script, quote } = evidence.gone;
  return { gone: { script, quote, old } };
}

async function gradingOf(run: Run, finding: Finding): Promise<Grading> {
  const { side } = run.planned;
  const there = await otherSide(run, scriptsElsewhere(side, finding.evidence));
  const gone = side === 'old' ? gradedOf(finding.gone) : there.gone;
  return { ...checkGraded(side, finding, there.check), ...goneGraded(finding, gone) };
}

function investigated({ replaying, planned, workshop }: Run, budget: Budget) {
  const { ports, harness, config, prepare, clones, agent, model, effort } = replaying;
  const { repository } = planned.case;
  const investigation = {
    agentHarness: harness,
    checkWorkshop: workshop,
    proc: ports.proc,
    machine: ports.machine,
    clock: budget.clock,
    assets: ports.assets,
    config: { ...config, prepare: prepare[repository] ?? [] },
    cwd: cloneOf(clones, repository),
    commit: commitOf(planned.case, planned.side),
    agent,
    spentMilliseconds: () => budget.spentMilliseconds(),
    ...(model === null ? {} : { model }),
    ...(effort === null ? {} : { effort }),
  };
  return investigate(investigation, ticketOf(replaying, planned.case));
}

const findingIn = ({ judged }: JudgedRun): Finding | undefined =>
  judged.kind === 'proposed' ? judged.finding : undefined;

export async function replayRun(replaying: Replaying, planned: PlannedRun): Promise<ReplayRun> {
  const { ports, turns } = replaying;
  const waiting = waitingTime(ports.clock);
  const workshop = guardedWorkshop({ workshop: ports.checkWorkshop, turns, waiting });
  const run = { replaying, planned, workshop };
  const judged = await investigated(run, budgetWithoutWaiting(ports.clock, waiting));
  const finding = findingIn(judged);
  const answered = agentRunOf(judged);
  if (finding === undefined) return answered;
  return { ...answered, ...(await gradingOf(run, finding)) };
}
