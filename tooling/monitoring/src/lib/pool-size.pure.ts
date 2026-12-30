import type { PoolSize } from './monitor.types.ts';

const STATUS_LINE = /^slot pool: \d+ of (\d+) cpu slots held(?:, (\d+) kept free)?/m;

export function poolSizeOf(slotCommandOutput: string): PoolSize | undefined {
  const match = STATUS_LINE.exec(slotCommandOutput);
  return match === null ? undefined : { capacity: Number(match[1]), pushReserve: Number(match[2] ?? 0) };
}
