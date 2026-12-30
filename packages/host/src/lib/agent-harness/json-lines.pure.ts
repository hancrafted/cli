import { isRecord } from './guards.pure.ts';
import type { JsonRecord } from './json-lines.types.ts';

export function jsonRecord(line: string): JsonRecord | undefined {
  try {
    const value: unknown = JSON.parse(line);
    return isRecord(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export const jsonLines = (stdout: string): JsonRecord[] =>
  stdout
    .split('\n')
    .map(jsonRecord)
    .filter((record) => record !== undefined);

export const recordAt = (record: JsonRecord, key: string): JsonRecord => {
  const value = record[key];
  return isRecord(value) ? value : {};
};

export const textAt = (record: JsonRecord, key: string): string => {
  const value = record[key];
  return typeof value === 'string' ? value : '';
};
