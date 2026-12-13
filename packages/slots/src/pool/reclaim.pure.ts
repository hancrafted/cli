import type { EpochMilliseconds } from '@hancrafted/kernel';
import type { MutexState } from './pool.types.ts';

export const HEARTBEAT_MILLISECONDS = 5_000;
const RECORD_STALE_MILLISECONDS = 60_000;
const MUTEX_STALE_MILLISECONDS = 10_000;

export function reclaimable(
  record: { readonly heartbeatAt: EpochMilliseconds },
  alive: boolean,
  now: EpochMilliseconds,
): boolean {
  return !alive || now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;
}

const MUTEX_LITTER = /^(mutex|break)\.(staging|taken)\./;
const RECORD_LITTER = /\.tmp$/;

export function litter(
  entry: {
    readonly place: 'pool' | 'records';
    readonly name: string;
    readonly modifiedAt: EpochMilliseconds | undefined;
  },
  now: EpochMilliseconds,
): boolean {
  const { place, name, modifiedAt } = entry;
  if (modifiedAt === undefined) return false;
  if (place === 'pool') return MUTEX_LITTER.test(name) && now - modifiedAt > MUTEX_STALE_MILLISECONDS;
  return RECORD_LITTER.test(name) && now - modifiedAt > RECORD_STALE_MILLISECONDS;
}

export function mutexBroken({ owner, modifiedAt, alive }: MutexState, now: EpochMilliseconds): boolean {
  if (owner === undefined) return modifiedAt !== undefined && now - modifiedAt > MUTEX_STALE_MILLISECONDS;
  return !alive || now - owner.acquiredAt > MUTEX_STALE_MILLISECONDS;
}
