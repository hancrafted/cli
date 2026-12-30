import type { MachineNames } from '@hancrafted/kernel';
import { linesWithoutUnseen } from '../text/visible-text.pure.ts';
import { withoutNames } from '../text/without-names.pure.ts';

const COLOUR_CODE = new RegExp(String.raw`\u001B\[[0-?]*[ -/]*[@-~]`, 'g');

export const publicText = (text: string, names: MachineNames): string =>
  withoutNames(linesWithoutUnseen(text.replace(COLOUR_CODE, '')), names);

export function publicValues<Value>(value: Value, names: MachineNames): Value {
  const clean = (_key: string, each: unknown): unknown => (typeof each === 'string' ? publicText(each, names) : each);
  return JSON.parse(JSON.stringify(value, clean)) as Value;
}
