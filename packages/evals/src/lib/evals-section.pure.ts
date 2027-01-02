import type { Checked, ConfigKey, ConfigSection, ShapeChecks } from '@hancrafted/kernel';

import type { EvalsConfig } from './evals-config.types.ts';

const KEYS = ['suiteFolders', 'sharedFolder'];

function refused<Value>(value: Value, key: ConfigKey, wayOut: string): Checked<Value> {
  return { value, faults: [{ code: 'CONFIG_INVALID_VALUE', key, wayOut }] };
}

const folderCheck =
  (shape: ShapeChecks) =>
  (value: unknown, key: ConfigKey): Checked<string> => {
    const folder = shape.folder(value, key);
    return folder.value.includes('*')
      ? refused('', key, `"${folder.value}" has a wildcard, which this key does not take; name each folder`)
      : folder;
  };

function checkSuiteFolders(value: unknown, shape: ShapeChecks): Checked<readonly string[]> {
  const key = ['suiteFolders'];
  return Array.isArray(value) && value.length === 0
    ? refused([], key, 'must name at least one folder, such as evals/skills/')
    : shape.list(value, key, folderCheck(shape));
}

export const EVALS_SECTION: ConfigSection<'evals', EvalsConfig> = {
  name: 'evals',
  defaults: { suiteFolders: ['evals/skills/'], sharedFolder: 'evals/shared/' },
  check: (merged, shape) => {
    const evals = shape.record(merged, [], KEYS);
    const suiteFolders = checkSuiteFolders(evals.value.suiteFolders, shape);
    const sharedFolder = folderCheck(shape)(evals.value.sharedFolder, ['sharedFolder']);
    return {
      value: { suiteFolders: suiteFolders.value, sharedFolder: sharedFolder.value },
      faults: [evals, suiteFolders, sharedFolder].flatMap(({ faults }) => faults),
    };
  },
};
