import type { AgentUsage } from '@hancrafted/kernel';
import { isRecord } from './guards.pure.ts';
import type { JsonRecord } from './json-lines.types.ts';

export const recordsIn = (value: unknown): JsonRecord[] =>
  isRecord(value) ? Object.values(value).filter(isRecord) : [];

export function modelsIn(value: unknown): { readonly models?: readonly string[] } {
  const models = isRecord(value) ? Object.keys(value) : [];
  return models.length === 0 ? {} : { models };
}

export const numberIn = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;

export function sumOf(records: readonly JsonRecord[], ...keys: readonly string[]): number | undefined {
  const values = records.flatMap((record) => keys.map((key) => numberIn(record[key])));
  const numbers = values.filter((value) => value !== undefined);
  return numbers.length === 0 || numbers.length < values.length
    ? undefined
    : numberIn(numbers.reduce((total, value) => total + value, 0));
}

export function usageOf(fields: AgentUsage): { readonly usage?: AgentUsage } {
  const reported = Object.entries(fields).filter(([, value]) => value !== undefined);
  return reported.length === 0 ? {} : { usage: Object.fromEntries(reported) };
}
