import type { EpochMilliseconds } from '@hancrafted/kernel';
import type { MutexOwner, MutexState } from './mutex.types.ts';

export const MUTEX_STALE_MILLISECONDS = 10_000;

function parse(text: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function decodeMutexOwner(text: string): MutexOwner | undefined {
  const fields = parse(text);
  if (fields === undefined || !isCount(fields.pid) || !isCount(fields.acquiredAt)) return undefined;
  if (typeof fields.token !== 'string') return undefined;
  return { pid: fields.pid, acquiredAt: fields.acquiredAt as EpochMilliseconds, token: fields.token };
}

export function mutexBroken({ owner, modifiedAt, alive }: MutexState, now: EpochMilliseconds): boolean {
  if (owner === undefined) return modifiedAt !== undefined && now - modifiedAt > MUTEX_STALE_MILLISECONDS;
  return !alive || now - owner.acquiredAt > MUTEX_STALE_MILLISECONDS;
}
