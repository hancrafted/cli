import { runTriage } from '../triage/run-triage.impure.ts';
import { agentRunOf } from './agent-run.pure.ts';
import type { Runners } from './run.types.ts';
import type { ScoreCase } from './score.types.ts';

export const FAILURES_IN_A_ROW = 3;

export async function runCases({ triage, width, keep, stopped }: Runners, cases: readonly ScoreCase[]): Promise<void> {
  const waiting = [...cases];
  let failedInARow = 0;
  const work = async (): Promise<void> => {
    for (let each = waiting.shift(); each !== undefined; each = waiting.shift()) {
      const run = agentRunOf(await runTriage(triage, each.ticket));
      failedInARow = run.kind === 'run-failed' ? failedInARow + 1 : 0;
      if (failedInARow === FAILURES_IN_A_ROW && waiting.length > 0) {
        waiting.length = 0;
        stopped();
      }
      try {
        keep(each.id, run);
      } catch (error) {
        waiting.length = 0;
        throw error;
      }
    }
  };
  const ended = await Promise.allSettled(Array.from({ length: Math.min(width, cases.length) }, work));
  for (const each of ended) if (each.status === 'rejected') throw each.reason;
}
