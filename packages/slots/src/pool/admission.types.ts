import type { AbsolutePath, LeaseId, Ports } from '@hancrafted/kernel';

import type { LeaseStore } from '../store/lease-store.types.ts';

export type SlotPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'>;

export interface PoolContext {
  readonly ports: SlotPorts;
  readonly root: AbsolutePath;
  readonly capacity: number;
  readonly pushReserve: number;
  readonly store: LeaseStore;
  readonly idle: () => Promise<number>;
  readonly sleepers: Set<() => void>;
  readonly nextId: () => LeaseId;
}
