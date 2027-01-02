import type { ConfigKey } from '@hancrafted/kernel';

import type { KeyFault } from '../../../response-contract/lib/config-fault.types.ts';
import { fileNameWayOut, folderWayOut } from '../tree/selector-grammar.pure.ts';
import { isMapping } from '../yaml/yaml-mapping.pure.ts';
import { invalidValue, keyFault, seenAt, unrecognisedKeys } from './key-faults.pure.ts';
import type { Axes, ListCheck, WayOutOf } from './selector-faults.types.ts';

const itemAt = (key: ConfigKey, index: number, wayOut: string): KeyFault => ({
  ...invalidValue(key, wayOut),
  foundAt: [...key, index],
});

const anyText: WayOutOf = () => undefined;

export const textListFaults: ListCheck = (written, key, wayOutOf = anyText) => {
  if (!Array.isArray(written)) return [invalidValue(key, 'must be a list of texts')];
  return written.flatMap((item: unknown, index) => {
    const wayOut = typeof item === 'string' ? wayOutOf(item) : `${JSON.stringify(item)} must be text`;
    return wayOut === undefined ? [] : [itemAt(key, index, wayOut)];
  });
};

export const tokensBy =
  (wayOutOf: WayOutOf, whenEmpty: string): ListCheck =>
  (written, key) =>
    Array.isArray(written) && written.length === 0
      ? [invalidValue(key, whenEmpty)]
      : textListFaults(written, key, wayOutOf);

const PATH_AXES: Axes = {
  folders: tokensBy(folderWayOut, 'must name at least one folder, such as docs/'),
  fileNames: tokensBy(fileNameWayOut, 'must name at least one file, such as index.md'),
};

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

// spec: packages/markdown/docs/decision-records/0007-selector-is-two-literal-axes.md#a-selector-is-two-literal-axes--folders-and-file-names--and-carries-no-glob
export function axisFaults(
  selector: Record<string, unknown>,
  at: ConfigKey,
  extraAxes: Axes = {},
): readonly KeyFault[] {
  return Object.entries({ ...PATH_AXES, ...extraAxes }).flatMap(([axis, check]) =>
    axis in selector ? check(selector[axis], [...at, axis]) : [],
  );
}

type Entry = Readonly<Record<string, unknown>>;

const NO_ENTRY = 'must be a list of maps with folders or fileNames';

const withinExclude = (fault: KeyFault, key: ConfigKey): KeyFault => ({
  ...fault,
  key,
  foundAt: fault.foundAt ?? fault.key,
});

function entryFaults(entry: Entry, key: ConfigKey, index: number): readonly KeyFault[] {
  const at = [...key, index];
  const unknown = unrecognisedKeys(entry, PATH_AXES, at);
  const missing = unknown.length > 0 ? [] : selectorMissingFaults(entry, at);
  return [
    ...unknown.map((fault) => withinExclude(fault, [...key, ...fault.key.slice(at.length)])),
    ...[...axisFaults(entry, at), ...missing].map((fault) => withinExclude(fault, key)),
  ];
}

export function exclusionFaults(rule: Record<string, unknown>, at: ConfigKey): readonly KeyFault[] {
  if (!('exclude' in rule)) return [];
  const key = [...at, 'exclude'];
  const written = rule.exclude;
  if (!Array.isArray(written)) return [invalidValue(key, NO_ENTRY)];
  return written.flatMap((entry: unknown, index) =>
    isMapping(entry) ? entryFaults(entry, key, index) : [itemAt(key, index, NO_ENTRY)],
  );
}
