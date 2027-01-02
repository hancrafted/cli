import type { ConfigFault, ConfigKey } from '@hancrafted/kernel';

import type { ConfigLayer, FaultReport, PlacedFault } from './reading.types.ts';

const isBelow = (key: ConfigKey, other: ConfigKey): boolean =>
  key.length > other.length && other.every((part, index) => part === key[index]);

export const foundAtOf = ({ key, foundAt }: ConfigFault): ConfigKey => foundAt ?? key;

const withoutConsequences = (faults: readonly ConfigFault[]): ConfigFault[] =>
  faults.filter((fault) => !faults.some((other) => isBelow(foundAtOf(fault), foundAtOf(other))));

export const shownKey = (key: ConfigKey): string =>
  key.map((part, index) => (typeof part === 'number' ? `[${part}]` : `${index === 0 ? '' : '.'}${part}`)).join('');

export const shownFault = ({ key, wayOut }: Pick<ConfigFault, 'key' | 'wayOut'>): string =>
  key.length === 0 ? wayOut : `${shownKey(key)} ${wayOut}`;

function placed({ key, code, wayOut, foundAt = key }: ConfigFault, { placeOf }: ConfigLayer): PlacedFault {
  const place = placeOf(foundAt);
  return { ...place, key: placeOf(key).key, foundAt: place.key, code, wayOut };
}

function byPlace(one: PlacedFault, other: PlacedFault): number {
  if (one.file === other.file) return one.line - other.line;
  return one.file < other.file ? -1 : 1;
}

export const linesOf = (faults: readonly PlacedFault[]): string[] =>
  faults.toSorted(byPlace).map((fault) => `${fault.file}:${fault.line}: ${shownFault(fault)}`);

export const reportOf = (faults: readonly ConfigFault[], layer: ConfigLayer): FaultReport => ({
  faults: faults.map((fault) => placed(fault, layer)),
  lines: linesOf(withoutConsequences(faults).map((fault) => placed(fault, layer))),
});
