import type { AbsolutePath, Ports } from '@hancrafted/kernel';

export type LockPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface Holder {
  readonly pid: number;
  readonly startedAt: string | null;
}

export interface ResultLock {
  take(file: AbsolutePath): void;
  release(): void;
}
