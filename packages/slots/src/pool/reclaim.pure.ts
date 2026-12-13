import type { EpochMilliseconds } from '@hancrafted/kernel';
import { MUTEX_STALE_MILLISECONDS } from '../mutex/lock-state.pure.ts';

export const HEARTBEAT_MILLISECONDS = 5_000;
const RECORD_STALE_MILLISECONDS = 60_000;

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
