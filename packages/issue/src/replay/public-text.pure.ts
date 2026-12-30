import type { MachineNames } from '@hancrafted/kernel';
import { linesWithoutUnseen } from '../text/visible-text.pure.ts';
import { withoutNames } from '../text/without-names.pure.ts';
import type { ReplayRun } from './replay-result.types.ts';

const COLOUR_CODE = new RegExp(String.raw`\u001B\[[0-?]*[ -/]*[@-~]`, 'g');

const ESCAPE = /(\\[nrt])/;

const betweenEscapes = (text: string, names: MachineNames): string =>
  text
    .split(ESCAPE)
    .map((part) => withoutNames(part, names))
    .join('');

export const publicText = (text: string, names: MachineNames): string =>
  betweenEscapes(withoutNames(linesWithoutUnseen(text.replace(COLOUR_CODE, '')), names), names);

export function publicValues<Value>(value: Value, names: MachineNames): Value {
  const clean = (_key: string, each: unknown): unknown => (typeof each === 'string' ? publicText(each, names) : each);
  return JSON.parse(JSON.stringify(value, clean)) as Value;
}

const withNames = (text: string, { homes, host, user }: MachineNames): string =>
  text
    .replaceAll('<home>', () => homes[0] ?? '<home>')
    .replaceAll('<host>', () => host)
    .replaceAll('<user>', () => user);

function textsToKeep(run: ReplayRun): readonly string[] {
  if (run.kind === 'answered') return [run.answer.output];
  if (run.kind !== 'proposed') return [];
  const { check, gone } = run.evidence;
  return [...('script' in check ? [check.script] : []), ...(gone === undefined ? [] : [gone.script])];
}

export function publicRun({ names: _names, ...run }: ReplayRun, names: MachineNames): ReplayRun {
  const texts = textsToKeep(run);
  const cleaned = texts.map((text) => publicText(text, names));
  const kept = publicValues(run, names) as ReplayRun;
  if (texts.every((text, index) => text === cleaned[index])) return kept;
  const replaced = texts.every((text, index) => text === withNames(cleaned[index] ?? '', names));
  return { ...kept, names: replaced ? 'replaced' : 'lost' };
}

export function runWithNames(run: ReplayRun, names: MachineNames): ReplayRun {
  if (run.names !== 'replaced') return run;
  const restore = (_key: string, each: unknown): unknown => (typeof each === 'string' ? withNames(each, names) : each);
  return JSON.parse(JSON.stringify(run, restore)) as ReplayRun;
}
