import type { ConfigFault } from '../../../response-contract/lib/config-fault.types.ts';
import { isFileNameToken, isFolderToken } from '../tree/selector-grammar.pure.ts';
import { isMapping } from '../yaml/yaml-mapping.pure.ts';

type ExtraAxes = Readonly<Record<string, (tokens: readonly string[]) => boolean>>;

const PATH_AXES: readonly string[] = ['folders', 'fileNames'];

export function invalidValue(location: string): ConfigFault {
  return { code: 'CONFIG_INVALID_VALUE', location };
}

export function unrecognisedKeys(written: Record<string, unknown>, known: object, at: string): readonly ConfigFault[] {
  return Object.keys(written)
    .filter((key) => !Object.hasOwn(known, key))
    .map((key): ConfigFault => ({ code: 'CONFIG_UNRECOGNISED_KEY', location: `${at}.${key}` }));
}

export function isStringList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function wellFormed(axis: string, tokens: readonly string[], extraAxes: ExtraAxes): boolean {
  if (axis === 'folders') return tokens.length > 0 && tokens.every(isFolderToken);
  if (axis === 'fileNames') return tokens.length > 0 && tokens.every(isFileNameToken);
  return extraAxes[axis](tokens);
}

export function selectorMissingFaults(
  rule: Record<string, unknown>,
  at: string,
  extraAxes: ExtraAxes = {},
): readonly ConfigFault[] {
  const axes = [...PATH_AXES, ...Object.keys(extraAxes)];
  return axes.some((axis) => axis in rule) ? [] : [{ code: 'CONFIG_SELECTOR_MISSING', location: at }];
}

export function tokenFaults(
  selector: Record<string, unknown>,
  at: string,
  extraAxes: ExtraAxes = {},
): readonly ConfigFault[] {
  return [...PATH_AXES, ...Object.keys(extraAxes)]
    .filter((axis) => {
      const written = selector[axis];
      return isStringList(written) && !wellFormed(axis, written, extraAxes);
    })
    .map((axis) => invalidValue(`${at}.${axis}`));
}

// spec: packages/markdown/docs/decision-records/0007-selector-is-two-literal-axes.md#a-selector-is-two-literal-axes--folders-and-file-names--and-carries-no-glob
export function axisFaults(
  selector: Record<string, unknown>,
  at: string,
  extraAxes: ExtraAxes = {},
): readonly ConfigFault[] {
  return [...PATH_AXES, ...Object.keys(extraAxes)]
    .filter((axis) => {
      if (!(axis in selector)) return false;
      const written = selector[axis];
      return !isStringList(written) || !wellFormed(axis, written, extraAxes);
    })
    .map((axis) => invalidValue(`${at}.${axis}`));
}

function entryFaults(entries: readonly Record<string, unknown>[], location: string): readonly ConfigFault[] {
  const unknownKeys = [
    ...new Set(entries.flatMap((entry) => Object.keys(entry).filter((key) => !PATH_AXES.includes(key)))),
  ];
  if (unknownKeys.length > 0) {
    return unknownKeys.map((key): ConfigFault => ({ code: 'CONFIG_UNRECOGNISED_KEY', location: `${location}.${key}` }));
  }
  if (entries.some((entry) => PATH_AXES.some((axis) => axis in entry && !isStringList(entry[axis])))) {
    return [invalidValue(location)];
  }
  if (entries.some((entry) => !PATH_AXES.some((axis) => axis in entry))) {
    return [{ code: 'CONFIG_SELECTOR_MISSING', location }];
  }
  return entries.some((entry) => tokenFaults(entry, location).length > 0) ? [invalidValue(location)] : [];
}

export function exclusionFaults(rule: Record<string, unknown>, at: string): readonly ConfigFault[] {
  if (!('excludeFiles' in rule)) return [];
  const location = `${at}.excludeFiles`;
  const written = rule.excludeFiles;
  if (!Array.isArray(written) || !written.every(isMapping)) return [invalidValue(location)];
  return entryFaults(written, location);
}
