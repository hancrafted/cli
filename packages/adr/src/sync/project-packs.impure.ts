import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { parseJsonObject } from './json-object.pure.ts';
import { absolute } from './observe.impure.ts';

const PROJECT_CONFIG = 'harness.config.json';

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

export function configuredPacks(fs: Fs, cwd: AbsolutePath): readonly string[] {
  const read = fs.read(absolute(cwd, PROJECT_CONFIG));
  if (read.kind !== 'text') return [];
  const { adrPacks: packs } = parseJsonObject(read.text, PROJECT_CONFIG);
  if (packs === undefined) return [];
  if (!isStringList(packs)) throw new Error(`${PROJECT_CONFIG}: adrPacks must be a list of pack ids`);
  return packs;
}
