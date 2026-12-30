import type { CheckReport } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { conclude } from '../evidence/conclude.pure.ts';
import type { CheckResult, Concluded, GoneResult } from '../evidence/conclude.types.ts';
import { factsOf } from '../evidence/facts.pure.ts';
import { resultOfReport } from '../evidence/script-result.pure.ts';
import type {
  Graded,
  GradedCheck,
  Grade,
  ProposedRun,
  ReplayResult,
  ReplayRun,
  Side,
  CheckVerdict,
} from './replay-result.types.ts';

const WORDS = { holds: 'holds', doesNotHold: 'does not hold' } as const;

const SAYS_WHY = "and the result on the Maintainer's machine says why";

export const NOT_PREPARED = `the copy could not be prepared, ${SAYS_WHY}`;

export const NOT_RUN = `the check could not be run, ${SAYS_WHY}`;

export const NOT_YET: Graded = {
  result: 'not graded',
  reasons: ['not graded yet'],
  publicReasons: ['not graded yet'],
};

export const notGraded = (publicReason: string, reason: string): Graded => ({
  result: 'not graded',
  reasons: [reason],
  publicReasons: [publicReason],
});

function faultOf(report: CheckReport): 'script' | 'unended' | 'machine' {
  if (report.verdict === 'trusted') return 'script';
  const codes = new Set(report.runs.map(({ exitCode }) => exitCode).filter((code) => code !== null));
  if (codes.size > 1 || report.runs.some(({ refusals, isUnclear }) => refusals.length > 0 && !isUnclear))
    return 'script';
  return report.runs.some(({ timedOut, exitCode }) => timedOut || exitCode === null) ? 'unended' : 'machine';
}

export const blamesMachine = (report: CheckReport): boolean =>
  report.verdict === 'unusable' && faultOf(report) === 'machine';

export function gradedOf(report: CheckReport, before: Graded = NOT_YET): Graded {
  const graded = resultOfReport(report, WORDS);
  if (graded.result !== 'unusable') return graded;
  const fault = faultOf(report);
  if (fault === 'machine') return { ...graded, result: 'not graded' };
  const isFirst = fault === 'unended' && !('unended' in before);
  return isFirst ? { ...graded, result: 'not graded', unended: true } : graded;
}

export function checkVerdictOf(check: GradedCheck | undefined): CheckVerdict {
  if (check === undefined) return 'none';
  const { old, new: changed } = check;
  if (old.result === 'holds') return 'green before the change';
  if (old.result !== 'does not hold') return old.result;
  if (changed.result === 'holds') return 'right';
  return changed.result === 'does not hold' ? 'red after the change' : changed.result;
}

const sidesOf = ({ check, gone }: ProposedRun): readonly Graded[] =>
  [check?.old, check?.new, gone?.old, gone?.new].filter((side) => side !== undefined);

export const isPending = (run: ReplayRun): boolean =>
  run.kind === 'answered' || (run.kind === 'proposed' && sidesOf(run).some(({ result }) => result === 'not graded'));

export const pendingIn = ({ selected, results }: Pick<ReplayResult, 'selected' | 'results'>): readonly string[] =>
  selected.filter((id) => {
    const run = Object.hasOwn(results, id) ? results[id]?.agent : undefined;
    return run !== undefined && isPending(run);
  });

const CHECKS: Readonly<Record<Grade, CheckResult | undefined>> = {
  holds: 'solved',
  'does not hold': 'not solved',
  unusable: 'unusable',
  'not graded': undefined,
};

const GONES: Readonly<Record<Grade, GoneResult | undefined>> = {
  holds: 'gone',
  'does not hold': 'still there',
  unusable: 'unusable',
  'not graded': undefined,
};

interface Seen {
  readonly config: TriageConfig;
  readonly labels: readonly string[];
  readonly side: Side;
}

export function concludedOf(run: ProposedRun, { config, labels, side }: Seen): Partial<Concluded> {
  const { proposal, evidence } = run;
  const check = run.check === undefined ? 'none' : CHECKS[run.check[side].result];
  const gone = run.gone === undefined ? 'none' : GONES[run.gone[side]?.result ?? 'not graded'];
  if (check === undefined || gone === undefined) return {};
  return conclude(factsOf({ config, proposal, labels, evidence, check, gone }));
}
