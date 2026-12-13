import type { AbsolutePath } from './brand.types.ts';

export type LeaseId = string & { readonly __brand: 'LeaseId' };

export type SlotPriority = 'push' | 'commit' | 'other';

export type SlotRequest =
  | { kind: 'cpu'; minimum: number; maximum: number; priority?: SlotPriority }
  | { kind: 'exclusive'; resource: `port:${number}` | `tool:${string}` };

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
  readonly environment: Readonly<Record<string, string>>;
  release(): void;
}

export interface PoolSnapshot {
  readonly bounded: boolean;
  readonly capacity: number;
  readonly holders: readonly {
    readonly id: LeaseId;
    readonly owner: LeaseOwner;
    readonly cpu: number;
    readonly resource?: string;
  }[];
  readonly waiting: readonly { readonly owner: LeaseOwner; readonly request: SlotRequest }[];
}

export interface SlotPool {
  acquire(request: SlotRequest, owner: LeaseOwner, signal?: AbortSignal): Promise<Lease>;
  snapshot(): PoolSnapshot;
}
