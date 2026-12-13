import type { LeaseId } from '@hancrafted/kernel';

export interface InheritedLease {
  readonly id: LeaseId;
  readonly cpu: number;
}
