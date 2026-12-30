import type { CheckWorkshop, Clock } from '@hancrafted/kernel';

export type Turns = () => Promise<() => void>;

export interface Waiting {
  milliseconds(): number;
  during<Value>(work: Promise<Value>): Promise<Value>;
}

export interface Guard {
  readonly workshop: CheckWorkshop;
  readonly turns: Turns;
  readonly waiting: Waiting;
}

export interface Budget {
  readonly clock: Clock;
  spentMilliseconds(): number;
}
