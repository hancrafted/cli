import type { ReplayCase } from './replay-set.types.ts';
import type { PlannedRun } from './runs.types.ts';

const RUNS_OF_A_BUG = 3;

function runsOfCase(each: ReplayCase): readonly PlannedRun[] {
  const olds = each.bug ? Array.from({ length: RUNS_OF_A_BUG }, (_, index) => `old-${index + 1}`) : ['old'];
  return [
    ...olds.map((turn) => ({ id: `${each.id}/${turn}`, side: 'old' as const, case: each })),
    { id: `${each.id}/new`, side: 'new', case: each },
  ];
}

export const runsOf = (cases: readonly ReplayCase[]): readonly PlannedRun[] => cases.flatMap(runsOfCase);

export const caseOfRun = (id: string): string => id.slice(0, id.indexOf('/'));
