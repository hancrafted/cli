import type { SlotPriority } from '@hancrafted/kernel';
import { checkoutNameOf } from './checkout-name.pure.ts';
import type { Holder, Liveness, Waiter } from './monitor.types.ts';

// decision: ARCH-005 §4
const STALE_MILLISECONDS = 60_000;

const PRIORITY_ORDER: readonly SlotPriority[] = ['push', 'commit', 'other'];

interface PoolRecord {
  readonly pid: number;
  readonly heartbeatAt: number;
  readonly owner: { readonly worktree: string; readonly label: string };
  readonly holding?: { readonly cpu: number };
  readonly grantedAt?: number;
  readonly request?: { readonly minimum: number; readonly maximum: number; readonly priority?: SlotPriority };
  readonly createdAt?: number;
}

function parsed(text: string): Partial<PoolRecord> {
  try {
    return (JSON.parse(text) ?? {}) as Partial<PoolRecord>;
  } catch {
    return {};
  }
}

function liveRecords(texts: readonly string[], { now, isAlive }: Liveness): PoolRecord[] {
  return texts
    .map(parsed)
    .filter((record): record is PoolRecord => record.pid !== undefined && record.owner !== undefined)
    .filter((record) => isAlive(record.pid) && now - record.heartbeatAt <= STALE_MILLISECONDS);
}

export function holdersOf(texts: readonly string[], liveness: Liveness): Holder[] {
  return liveRecords(texts, liveness)
    .flatMap(({ owner, holding, grantedAt }) =>
      holding === undefined || grantedAt === undefined
        ? []
        : {
            checkout: checkoutNameOf(owner.worktree),
            step: owner.label,
            slots: holding.cpu,
            heldMilliseconds: liveness.now - grantedAt,
          },
    )
    .sort((left, right) => right.heldMilliseconds - left.heldMilliseconds);
}

const rankOf = ({ priority }: Waiter): number => PRIORITY_ORDER.indexOf(priority);

export function waitersOf(texts: readonly string[], liveness: Liveness): Waiter[] {
  return liveRecords(texts, liveness)
    .flatMap(({ owner, request, createdAt }) =>
      request === undefined || createdAt === undefined
        ? []
        : {
            checkout: checkoutNameOf(owner.worktree),
            step: owner.label,
            minimum: request.minimum,
            maximum: request.maximum,
            priority: request.priority ?? 'other',
            waitedMilliseconds: liveness.now - createdAt,
          },
    )
    .sort((left, right) => rankOf(left) - rankOf(right) || right.waitedMilliseconds - left.waitedMilliseconds);
}
