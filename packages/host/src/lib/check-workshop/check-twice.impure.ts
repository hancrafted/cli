import type { CheckReport, CheckRun } from '@hancrafted/kernel';
import { attemptRun } from './check-attempt.impure.ts';
import { reportOf, spoils } from './check-verdict.pure.ts';
import type { Attempt, RefusalWitness, Workbench } from './check-workshop.types.ts';

const RUNS_COUNTED = 2;

const MOST_TRIES = 3;

const PAUSE_BETWEEN_RUNS_MILLISECONDS = 2000;

async function runUntilSeen(
  bench: Workbench,
  witness: RefusalWitness,
  { script, after }: { readonly script: string; readonly after: number },
): Promise<Attempt> {
  let endedAt = after;
  for (let tries = 1; ; tries += 1) {
    const sight = await witness.look();
    if (sight.kind === 'blind') return { endedAt, unseen: sight.reason };
    const earliestStart = endedAt + PAUSE_BETWEEN_RUNS_MILLISECONDS;
    const attempt = await attemptRun(bench, { witness, log: sight.log, script, earliestStart });
    endedAt = attempt.endedAt;
    const isSettled = attempt.unseen === undefined || attempt.run === undefined || spoils(attempt.run);
    if (isSettled) return attempt;
    if (tries === MOST_TRIES) return { ...attempt, unseen: `${attempt.unseen}, in ${MOST_TRIES} tries` };
  }
}

export async function checkTwice(bench: Workbench, witness: RefusalWitness, script: string): Promise<CheckReport> {
  const runs: CheckRun[] = [];
  let after = Number.NEGATIVE_INFINITY;
  while (runs.length < RUNS_COUNTED) {
    const { run, unseen, endedAt } = await runUntilSeen(bench, witness, { script, after });
    if (run !== undefined) runs.push(run);
    if (run === undefined || unseen !== undefined || spoils(run)) return reportOf(runs, unseen);
    after = endedAt;
  }
  return reportOf(runs);
}
