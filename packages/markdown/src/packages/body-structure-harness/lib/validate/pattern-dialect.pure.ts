import { compiles } from '../../../foundation/lib/config/pattern-dialect.pure.ts';

const LITERAL_RUN = /^\^(?:[^\\^$.|?*+()[\]{}]|\\[\\^$.|?*+()[\]{}])*\$$/u;

export function isPattern(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && compiles(value);
}

export function isAnchoredLiteral(pattern: string): boolean {
  return LITERAL_RUN.test(pattern);
}
