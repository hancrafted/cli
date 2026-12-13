declare const verdictBrand: unique symbol;

export const NOT_GRADED_OUTCOME = 'not-graded';
export const NOT_GRADED_PREFIX = 'not graded:';

export interface Verdict {
  readonly [verdictBrand]: true;
  readonly pass: boolean;
  readonly score: number;
  readonly reason: string;
  readonly metadata?: { readonly outcome: typeof NOT_GRADED_OUTCOME };
}

export const verdict = (pass: boolean, reason: string): Verdict => ({ pass, score: pass ? 1 : 0, reason }) as Verdict;

export function notGraded(reason: string): Verdict {
  const trimmed = reason.trim();
  if (trimmed === '') throw new Error('notGraded needs a reason: why could this run not be graded?');
  const prefixed = trimmed.startsWith(NOT_GRADED_PREFIX) ? trimmed : `${NOT_GRADED_PREFIX} ${trimmed}`;
  return { pass: true, score: 1, reason: prefixed, metadata: { outcome: NOT_GRADED_OUTCOME } } as Verdict;
}
