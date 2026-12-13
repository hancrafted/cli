import type { EpochMilliseconds, Ports } from '@hancrafted/kernel';

export type MutexPorts = Pick<Ports, 'fs' | 'proc' | 'clock'>;

export interface MutexOwner {
  readonly pid: number;
  readonly acquiredAt: EpochMilliseconds;
  readonly token: string;
}

export interface MutexState {
  readonly owner: MutexOwner | undefined;
  readonly modifiedAt: EpochMilliseconds | undefined;
  readonly alive: boolean;
}
