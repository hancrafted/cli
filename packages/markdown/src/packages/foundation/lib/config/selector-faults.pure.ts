import type { ConfigKey } from '@hancrafted/kernel';

import type { KeyFault } from '../../../response-contract/lib/config-fault.types.ts';
import { fileNameWayOut, folderWayOut } from '../tree/selector-grammar.pure.ts';
import { isMapping } from '../yaml/yaml-mapping.pure.ts';
import { invalidValue, keyFault, seenAt, unrecognisedKeys } from './key-faults.pure.ts';
import type { Axes, AxisCheck, TokenProblem } from './selector-faults.types.ts';

export function tokensBy(wayOutOf: (token: string) => string | undefined, whenEmpty: string): AxisCheck {
  return (tokens) => {
    if (tokens.length === 0) return { foundAt: [], wayOut: whenEmpty };
    const problems = tokens.flatMap((token, index): TokenProblem[] => {
      const wayOut = wayOutOf(token);
      return wayOut === undefined ? [] : [{ foundAt: [index], wayOut }];
    });
    return problems[0];
  };
}

const PATH_AXES: Axes = {
  folders: tokensBy(folderWayOut, 'must name at least one folder, such as docs/'),
  fileNames: tokensBy(fileNameWayOut, 'must name at least one file, such as index.md'),
};

export function isStringList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

const NO_STRING_LIST = 'must be a list of texts';

const placed = (key: ConfigKey, { foundAt, wayOut }: TokenProblem): KeyFault => ({
  ...invalidValue(key, wayOut),
  foundAt: [...key, ...foundAt],
});

export const noStringList = (key: ConfigKey): KeyFault => invalidValue(key, NO_STRING_LIST);

const withoutSelector = (key: ConfigKey, axes: Axes): KeyFault =>
  seenAt(
    'folders',
    keyFault('CONFIG_SELECTOR_MISSING', key, `must choose files; add ${Object.keys(axes).join(' or ')}`),
  );

export function selectorMissingFaults(
  rule: Record<string, unknown>,
  at: ConfigKey,
  extraAxes: Axes = {},
): readonly KeyFault[] {
  const axes = { ...PATH_AXES, ...extraAxes };
  return Object.keys(axes).some((axis) => axis in rule) ? [] : [withoutSelector(at, axes)];
}

export function tokenFaults(selector: Record<string, unknown>, at: ConfigKey): readonly KeyFault[] {
  return Object.entries(PATH_AXES).flatMap(([axis, check]) => {
    const written = selector[axis];
    const problem = isStringList(written) ? check(written) : undefined;
    return problem === undefined ? [] : [placed([...at, axis], problem)];
  });
}

// spec: packages/markdown/docs/decision-records/0007-selector-is-two-literal-axes.md#a-selector-is-two-literal-axes--folders-and-file-names--and-carries-no-glob
export function axisFaults(
  selector: Record<string, unknown>,
  at: ConfigKey,
  extraAxes: Axes = {},
): readonly KeyFault[] {
  return Object.entries({ ...PATH_AXES, ...extraAxes }).flatMap(([axis, check]) => {
    if (!(axis in selector)) return [];
    const written = selector[axis];
    const problem = isStringList(written) ? check(written) : { foundAt: [], wayOut: NO_STRING_LIST };
    return problem === undefined ? [] : [placed([...at, axis], problem)];
  });
}

type Entries = readonly Record<string, unknown>[];

const withinExclude = (fault: KeyFault, key: ConfigKey, place: ConfigKey): KeyFault => ({
  ...fault,
  key,
  foundAt: [...place, ...(fault.foundAt ?? fault.key)],
});

function unknownEntryKeys(entries: Entries, key: ConfigKey): readonly KeyFault[] {
  const unknown = entries.flatMap((entry, index) => unrecognisedKeys(entry, PATH_AXES, [index]));
  const names = unknown.map((fault) => String(fault.key[1]));
  return unknown.flatMap((fault, index) =>
    names.indexOf(names[index]) === index ? [withinExclude(fault, [...key, names[index]], key)] : [],
  );
}

const listFaults = (entry: Entries[number], at: ConfigKey): readonly KeyFault[] =>
  Object.keys(PATH_AXES)
    .filter((axis) => axis in entry && !isStringList(entry[axis]))
    .map((axis) => noStringList([...at, axis]));

function entryFaults(entries: Entries, key: ConfigKey): readonly KeyFault[] {
  const unknown = unknownEntryKeys(entries, key);
  if (unknown.length > 0) return unknown;
  const found = [listFaults, selectorMissingFaults, tokenFaults].flatMap((faultsOf) =>
    entries.flatMap((entry, index) => faultsOf(entry, [index])),
  );
  return found.slice(0, 1).map((fault) => withinExclude(fault, key, key));
}

export function exclusionFaults(rule: Record<string, unknown>, at: ConfigKey): readonly KeyFault[] {
  if (!('exclude' in rule)) return [];
  const key = [...at, 'exclude'];
  const written = rule.exclude;
  if (!Array.isArray(written) || !written.every(isMapping)) {
    return [invalidValue(key, 'must be a list of maps with folders or fileNames')];
  }
  return entryFaults(written, key);
}
