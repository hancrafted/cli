import type { CheckReport } from '@hancrafted/kernel';
import type { CheckResult, GoneResult } from '../evidence/conclude.types.ts';
import type { ScriptResult } from '../evidence/finding.types.ts';
import type { Graded, GradedCheck, Outcome, Verdict } from './replay-result.types.ts';

const OUTCOMES: Readonly<Record<Exclude<CheckResult | GoneResult, 'none'>, Outcome>> = {
  solved: 'holds',
  gone: 'holds',
  'not solved': 'does not hold',
  'still there': 'does not hold',
  unusable: 'unusable',
};

export function gradedOf({ result, ...rest }: ScriptResult<CheckResult | GoneResult>): Graded {
  return { ...rest, result: result === 'none' ? 'unusable' : OUTCOMES[result] };
}

export function verdictOf(check: Pick<GradedCheck, 'old' | 'new'> | undefined): Verdict {
  if (check === undefined) return 'none';
  const { old, new: changed } = check;
  if (old.result === 'holds') return 'green before the change';
  if (old.result === 'unusable' || changed.result === 'unusable') return 'unusable';
  return changed.result === 'holds' ? 'right' : 'red after the change';
}

export function blamesMachine({ verdict, runs }: CheckReport): boolean {
  if (verdict !== 'unusable') return false;
  const flawed = runs.some((run) => run.timedOut || run.exitCode === null || run.refusals.length > 0);
  return !flawed && new Set(runs.map((run) => run.exitCode)).size < 2;
}
