import { isRecord } from '../guards.pure.ts';

export type JsonRecord = Readonly<Record<string, unknown>>;

function recordOf(line: string): JsonRecord | undefined {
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
    .map(recordOf)
    .filter((record) => record !== undefined);

export const recordAt = (record: JsonRecord, key: string): JsonRecord => {
  const value = record[key];
  return isRecord(value) ? value : {};
};

export const textAt = (record: JsonRecord, key: string): string => {
  const value = record[key];
  return typeof value === 'string' ? value : '';
};
