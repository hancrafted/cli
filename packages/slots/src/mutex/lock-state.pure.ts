import type { EpochMilliseconds } from '@hancrafted/kernel';

import type { Generation, MutexOwner } from './mutex.types.ts';

const MUTEX_STALE_MILLISECONDS = 10_000;
const GENERATION_NAME = /^\d+$/;
const PRIVATE_PREFIXES = ['staging.', 'trash.'] as const;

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

const olderThanStale = (since: EpochMilliseconds | undefined, now: EpochMilliseconds): boolean =>
  since !== undefined && now - since > MUTEX_STALE_MILLISECONDS;

export function vacant(generation: Generation, waitedMilliseconds: number): boolean {
  switch (generation.kind) {
    case 'released':
      return true;
    case 'held':
      return !generation.alive || waitedMilliseconds > MUTEX_STALE_MILLISECONDS;
    case 'unreadable':
      return waitedMilliseconds > MUTEX_STALE_MILLISECONDS;
  }
}

export function highestGeneration(names: readonly string[]): number | undefined {
  const numbers = names.filter((name) => GENERATION_NAME.test(name)).map(Number);
  return numbers.length === 0 ? undefined : Math.max(...numbers);
}

export const stagingName = (token: string): string => `staging.${token}`;

export const trashName = (token: string, name: string): string => `trash.${token}.${name}`;

export function mutexLitter(
  entry: { readonly name: string; readonly modifiedAt: EpochMilliseconds | undefined },
  holding: number,
  now: EpochMilliseconds,
): boolean {
  if (GENERATION_NAME.test(entry.name)) return Number(entry.name) < holding;
  const isPrivate = PRIVATE_PREFIXES.some((prefix) => entry.name.startsWith(prefix));
  return isPrivate && olderThanStale(entry.modifiedAt, now);
}
