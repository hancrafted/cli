import type { SlotPool } from '@hancrafted/kernel';

import type { InheritedLease } from './inherited-lease.types.ts';

export interface LeasePools {
  readonly inherited: InheritedLease | undefined;
  readonly machine: SlotPool;
  readonly unbounded: SlotPool;
}
