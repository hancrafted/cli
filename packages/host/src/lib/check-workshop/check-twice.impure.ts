import type { CheckReport } from '@hancrafted/kernel';
import { stopHereWhenEnding } from '../end-on-signal.impure.ts';
import { attemptRun } from './check-attempt.impure.ts';
import { NO_TIME_LEFT, reportOf, spoils } from './check-verdict.pure.ts';
import type { Attempt, CheckGiven, RefusalWitness, Workbench } from './check-workshop.types.ts';

const RUNS_COUNTED = 2;

const MOST_TRIES = 3;

const PAUSE_BETWEEN_RUNS_MILLISECONDS = 2000;

const isSettled = ({ run, unseen }: Attempt): boolean => unseen === undefined || run === undefined || spoils(run);

async function runUntilSeen(
  bench: Workbench,
  witness: RefusalWitness,
  { script, deadline, after }: Omit<CheckGiven, 'runs'> & { readonly after: number },
): Promise<Attempt> {
  let endedAt = after;
  for (let tries = 1; ; tries += 1) {
    await stopHereWhenEnding();
    if (performance.now() >= deadline) return { endedAt, unseen: NO_TIME_LEFT };
    const sight = await witness.look();
    if (sight.kind === 'blind') return { endedAt, unseen: sight.reason };
    const earliestStart = endedAt + PAUSE_BETWEEN_RUNS_MILLISECONDS;
    const attempt = await attemptRun(bench, { witness, eyes: sight, script, deadline, earliestStart });
    endedAt = attempt.endedAt;
    if (isSettled(attempt)) return attempt;
    if (tries === MOST_TRIES) return { ...attempt, unseen: `${attempt.unseen}, in ${MOST_TRIES} tries` };
  }
}

export async function checkTwice(bench: Workbench, witness: RefusalWitness, given: CheckGiven): Promise<CheckReport> {
  const { runs } = given;
  let after = Number.NEGATIVE_INFINITY;
  while (runs.length < RUNS_COUNTED) {
    const { run, unseen, endedAt } = await runUntilSeen(bench, witness, { ...given, after });
    if (run !== undefined) runs.push(run);
    if (run === undefined || unseen !== undefined || spoils(run)) return reportOf(runs, unseen);
    after = endedAt;
  }
  return reportOf(runs);
}
