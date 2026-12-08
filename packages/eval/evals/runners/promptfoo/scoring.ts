import { SKIPPED_REASON_PREFIX } from './report.pure.ts';

interface Component {
  readonly pass?: boolean;
  readonly score?: number;
  readonly reason?: string;
}

interface ScoringContext {
  readonly componentResults?: readonly Component[];
}

/**
 * promptfoo's `assertScoringFunction`: the row's score is the mean of the checks that were observed,
 * so a check the CLI cannot show (skipped) neither raises nor lowers it.
 */
export function scoreWithoutSkipped(
  _namedScores: Record<string, number>,
  context: ScoringContext,
): { pass: boolean; score: number; reason: string } {
  const all = context.componentResults ?? [];
  const counted = all.filter((component) => !component.reason?.startsWith(SKIPPED_REASON_PREFIX));
  if (counted.length === 0) return { pass: true, score: 1, reason: `every check was skipped (${all.length})` };
  const failed = counted.filter((component) => component.pass !== true);
  const score = counted.reduce((sum, component) => sum + (component.score ?? 0), 0) / counted.length;
  return {
    pass: failed.length === 0,
    score,
    reason:
      failed.length === 0
        ? `all ${counted.length} observed checks passed (${all.length - counted.length} skipped)`
        : failed.map((component) => component.reason ?? 'failed').join('; '),
  };
}
