import type { EpochMilliseconds } from '@hancrafted/kernel';

export const HEARTBEAT_MILLISECONDS = 5_000;
const RECORD_STALE_MILLISECONDS = 60_000;

export function reclaimable(
  record: { readonly heartbeatAt: EpochMilliseconds },
  alive: boolean,
  now: EpochMilliseconds,
): boolean {
  return !alive || now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;
}

const RECORD_LITTER = /\.tmp$/;

export function litter(
  entry: { readonly name: string; readonly modifiedAt: EpochMilliseconds | undefined },
  now: EpochMilliseconds,
): boolean {
  const { name, modifiedAt } = entry;
  return modifiedAt !== undefined && RECORD_LITTER.test(name) && now - modifiedAt > RECORD_STALE_MILLISECONDS;
}
