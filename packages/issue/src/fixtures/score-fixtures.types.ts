import type { Expectation } from '../score/score.types.ts';

export interface Expected {
  readonly type: string;
  readonly domain: Expectation;
}
