import type { EpochMilliseconds } from '@hancrafted/kernel';

export type Entry =
  | { kind: 'file'; text: string; mode?: number }
  | { kind: 'directory' }
  | { kind: 'symlink'; target: string };

export interface MemoryTime {
  readonly startedAt: EpochMilliseconds;
  now(): EpochMilliseconds;
}
