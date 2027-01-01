import type { AbsolutePath } from './brand.types.ts';

export type LeaseId = string & { readonly __brand: 'LeaseId' };

export type SlotPriority = 'push' | 'commit' | 'other';

export interface SlotRequest {
  readonly kind: 'cpu';
  readonly minimum: number;
  readonly maximum: number;
  readonly priority?: SlotPriority;
}

export interface LeaseOwner {
  readonly repo: AbsolutePath;
  readonly worktree: AbsolutePath;
  readonly label: string;
  readonly session?: string;
}

export interface Lease {
  readonly id: LeaseId;
  readonly cpu: number;
  readonly timeoutScale: number;
  readonly loweredMinimum?: { readonly asked: number; readonly available: number } | undefined;
  readonly environment: Readonly<Record<string, string>>;
  release(): void;
}

export interface PoolSnapshot {
  readonly bounded: boolean;
  readonly capacity: number;
  readonly pushReserve?: number;
  readonly holders: readonly {
    readonly id: LeaseId;
    readonly owner: LeaseOwner;
    readonly cpu: number;
  }[];
  readonly waiting: readonly { readonly owner: LeaseOwner; readonly request: SlotRequest }[];
}

export interface SlotPool {
  acquire(request: SlotRequest, owner: LeaseOwner, signal?: AbortSignal): Promise<Lease>;
  snapshot(): PoolSnapshot;
}
