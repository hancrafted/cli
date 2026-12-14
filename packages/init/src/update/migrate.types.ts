import type { Declared } from './choices.types.ts';

export interface Migration {
  readonly declared: Declared;
  readonly lines: readonly string[];
}
