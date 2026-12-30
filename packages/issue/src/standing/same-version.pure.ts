import type { Version } from '../record/verdict.types.ts';

const VERSION_NAMES: Readonly<Record<keyof Version, string>> = {
  agent: 'agent',
  model: 'model',
  effort: 'effort',
  skillHash: 'skill',
  fieldsHash: '`fields` in the config',
};

export const differingIn = (left: Version, right: Version): readonly string[] =>
  (Object.keys(VERSION_NAMES) as readonly (keyof Version)[])
    .filter((key) => left[key] !== right[key])
    .map((key) => VERSION_NAMES[key]);

export const isSameVersion = (left: Version, right: Version): boolean => differingIn(left, right).length === 0;
