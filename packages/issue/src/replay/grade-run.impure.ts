import type { PreparedCommit } from '@hancrafted/kernel';
import { reasonOf } from '../command/reason-of.pure.ts';
import { LIMIT_MILLISECONDS } from '../triage/time-limit.pure.ts';
import { closeCopy, openCopy } from './copy.impure.ts';
import { blamesMachine, concludedOf, gradedOf, NOT_PREPARED, NOT_RUN, notGraded } from './grade.pure.ts';
import type { Graded, ProposedRun, Side } from './replay-result.types.ts';
import type { Replaying } from './replay-run.types.ts';
import type { PlannedRun } from './runs.types.ts';
import { waitingLabelOf } from './waiting-label.pure.ts';

const TIME_OF_A_TICKET = { milliseconds: LIMIT_MILLISECONDS };

const SIDES: readonly Side[] = ['old', 'new'];

type Name = 'check' | 'gone';

const NAMES: readonly Name[] = ['check', 'gone'];

function scriptOf({ evidence }: ProposedRun, name: Name): string {
  if (name === 'gone') return evidence.gone?.script ?? '';
  return 'script' in evidence.check ? evidence.check.script : '';
}

const ungraded = (run: ProposedRun, side: Side): readonly Name[] =>
  NAMES.filter((name) => run[name]?.[side]?.result === 'not graded');

async function graded(prepared: PreparedCommit, script: string, before: Graded | undefined): Promise<Graded> {
  try {
    const report = await prepared.check(script, TIME_OF_A_TICKET);
    return gradedOf(blamesMachine(report) ? await prepared.check(script, TIME_OF_A_TICKET) : report, before);
  } catch (error) {
    return notGraded(NOT_RUN, reasonOf(error));
  }
}

const withGrade = (run: ProposedRun, name: Name, sides: Partial<Record<Side, Graded>>): ProposedRun => ({
  ...run,
  [name]: { ...run[name], ...sides },
});

async function gradedSide(replaying: Replaying, planned: PlannedRun, at: { run: ProposedRun; side: Side }) {
  const { side } = at;
  const names = ungraded(at.run, side);
  if (names.length === 0) return at.run;
  let { run } = at;
  const opened = await openCopy(replaying, planned, side);
  if (opened.kind === 'trouble') {
    for (const name of names) run = withGrade(run, name, { [side]: notGraded(NOT_PREPARED, opened.problem) });
    return run;
  }
  for (const name of names) {
    const result = await graded(opened.prepared, scriptOf(run, name), run[name]?.[side]);
    run = withGrade(run, name, { [side]: result });
  }
  await closeCopy(replaying, planned, opened.prepared);
  return run;
}

export async function gradedRun(replaying: Replaying, planned: PlannedRun, run: ProposedRun): Promise<ProposedRun> {
  const { config } = replaying;
  let now = run;
  for (const side of SIDES) now = await gradedSide(replaying, planned, { run: now, side });
  return { ...now, ...concludedOf(now, { config, labels: [waitingLabelOf(config)], side: planned.side }) };
}
