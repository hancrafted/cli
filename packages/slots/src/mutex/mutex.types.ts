import type { EpochMilliseconds, Ports } from '@hancrafted/kernel';

export type MutexPorts = Pick<Ports, 'fs' | 'proc' | 'clock'>;

export interface MutexOwner {
  readonly pid: number;
  readonly acquiredAt: EpochMilliseconds;
  readonly token: string;
}

export type Generation =
  | { readonly kind: 'released' }
  | { readonly kind: 'held'; readonly owner: MutexOwner; readonly alive: boolean }
  | { readonly kind: 'unreadable'; readonly modifiedAt: EpochMilliseconds | undefined };
