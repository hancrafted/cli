import type { ConfigKey } from '@hancrafted/kernel';

export interface TokenProblem {
  readonly foundAt: ConfigKey;
  readonly wayOut: string;
}

export type AxisCheck = (tokens: readonly string[]) => TokenProblem | undefined;

export type Axes = Readonly<Record<string, AxisCheck>>;
