import type { Locator } from './part.types.ts';

export type BlockLocator = Extract<Locator, { kind: 'block' }>;

export interface BlockSpan {
  readonly from: number;
  readonly bodyFrom: number;
  readonly bodyTo: number;
  readonly to: number;
}
