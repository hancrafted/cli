interface Version {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly string[];
}

type Operator = '<' | '<=' | '>' | '>=' | '=';

interface Comparator {
  readonly operator: Operator;
  readonly version: Version;
}

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

const PARTIAL =
  /^(<=|>=|<|>|=|~|\^)?v?(\d+|[xX*])(?:\.(\d+|[xX*])(?:\.(\d+|[xX*])(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?)?)?$/;

const WILDCARD = /^[xX*]$/;

const NUMERIC = /^\d+$/;

function parseVersion(text: string): Version | undefined {
  const match = VERSION.exec(text.trim());
  if (match === null) return undefined;
  const [, major, minor, patch, prerelease] = match;
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    prerelease: prerelease === undefined ? [] : prerelease.split('.'),
  };
}

function compareIdentifiers(left: string, right: string): number {
  const leftNumeric = NUMERIC.test(left);
  const rightNumeric = NUMERIC.test(right);
  if (leftNumeric && rightNumeric) return Number(left) - Number(right);
  if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function comparePrerelease(left: readonly string[], right: readonly string[]): number {
  if (left.length === 0 || right.length === 0) return right.length - left.length;
  const shared = Math.min(left.length, right.length);
  for (let index = 0; index < shared; index += 1) {
    const order = compareIdentifiers(left[index], right[index]);
    if (order !== 0) return order;
  }
  return left.length - right.length;
}

function compare(left: Version, right: Version): number {
  return (
    left.major - right.major ||
    left.minor - right.minor ||
    left.patch - right.patch ||
    comparePrerelease(left.prerelease, right.prerelease)
  );
}

interface PartialVersion {
  readonly major: number;
  readonly minor: number | undefined;
  readonly patch: number | undefined;
  readonly prerelease: readonly string[];
}

const at = (major: number, minor = 0, patch = 0): Version => ({ major, minor, patch, prerelease: [] });

const lowestOf = ({ major, minor, patch, prerelease }: PartialVersion): Version => ({
  ...at(major, minor, patch),
  prerelease,
});

const between = (lowest: Version, below: Version): Comparator[] => [
  { operator: '>=', version: lowest },
  { operator: '<', version: below },
];

const NOTHING: Comparator[] = [{ operator: '<', version: at(0) }];

function caret(partial: PartialVersion): Comparator[] {
  const { major, minor, patch } = partial;
  const lowest = lowestOf(partial);
  if (major > 0 || minor === undefined) return between(lowest, at(major + 1));
  if (minor > 0 || patch === undefined) return between(lowest, at(0, minor + 1));
  return between(lowest, at(0, 0, patch + 1));
}

function tilde(partial: PartialVersion): Comparator[] {
  const { major, minor } = partial;
  return between(lowestOf(partial), minor === undefined ? at(major + 1) : at(major, minor + 1));
}

function unpatched(operator: string, { major, minor }: PartialVersion): Comparator[] {
  const lowest = at(major, minor);
  const nextUp = minor === undefined ? at(major + 1) : at(major, minor + 1);
  if (operator === '>') return [{ operator: '>=', version: nextUp }];
  if (operator === '>=') return [{ operator: '>=', version: lowest }];
  if (operator === '<') return [{ operator: '<', version: lowest }];
  if (operator === '<=') return [{ operator: '<', version: nextUp }];
  return between(lowest, nextUp);
}

const numberOrWildcard = (text: string | undefined): number | undefined =>
  text === undefined || WILDCARD.test(text) ? undefined : Number(text);

function exactly(operator: string, partial: PartialVersion): Comparator[] {
  return [{ operator: operator === '' ? '=' : (operator as Operator), version: lowestOf(partial) }];
}

function bounded(operator: string, partial: PartialVersion): Comparator[] {
  if (operator === '^') return caret(partial);
  if (operator === '~') return tilde(partial);
  return partial.patch === undefined ? unpatched(operator, partial) : exactly(operator, partial);
}

const anyVersion = (operator: string): Comparator[] => (operator === '<' || operator === '>' ? NOTHING : []);

const identifiersOf = (prereleaseText: string | undefined): string[] => prereleaseText?.split('.') ?? [];

function partialOf([majorText, minorText, patchText, prereleaseText]: readonly (string | undefined)[]): PartialVersion {
  const minor = numberOrWildcard(minorText);
  const patch = minor === undefined ? undefined : numberOrWildcard(patchText);
  return { major: Number(majorText), minor, patch, prerelease: identifiersOf(prereleaseText) };
}

function comparatorsOf(token: string): Comparator[] | undefined {
  const match = PARTIAL.exec(token);
  if (match === null) return undefined;
  const [, operator = '', ...parts] = match;
  if (WILDCARD.test(parts[0])) return anyVersion(operator);
  return bounded(operator, partialOf(parts));
}

function comparatorSetOf(text: string): Comparator[] | undefined {
  const tokens = text
    .trim()
    .replace(/(<=|>=|<|>|=|~|\^)\s+/g, '$1')
    .split(/\s+/)
    .filter((token) => token !== '');
  const comparators: Comparator[] = [];
  for (const token of tokens) {
    const parsed = comparatorsOf(token);
    if (parsed === undefined) return undefined;
    comparators.push(...parsed);
  }
  return comparators;
}

function comparatorSetsOf(rangeText: string): Comparator[][] | undefined {
  const alternatives = rangeText.split('||');
  if (alternatives.length > 1 && alternatives.some((alternative) => alternative.trim() === '')) return undefined;
  const sets: Comparator[][] = [];
  for (const alternative of alternatives) {
    const set = comparatorSetOf(alternative);
    if (set === undefined) return undefined;
    sets.push(set);
  }
  return sets;
}

const HOLDS: Readonly<Record<Operator, (order: number) => boolean>> = {
  '<': (order) => order < 0,
  '<=': (order) => order <= 0,
  '>': (order) => order > 0,
  '>=': (order) => order >= 0,
  '=': (order) => order === 0,
};

const isExactly = (set: readonly Comparator[], version: Version): boolean =>
  set.length === 1 && set[0].operator === '=' && compare(version, set[0].version) === 0;

export const isRange = (rangeText: string): boolean => comparatorSetsOf(rangeText) !== undefined;

export function satisfies(versionText: string, rangeText: string): boolean {
  const version = parseVersion(versionText);
  const sets = comparatorSetsOf(rangeText);
  if (version === undefined || sets === undefined) return false;
  if (version.prerelease.length > 0) return sets.some((set) => isExactly(set, version));
  return sets.some((set) => set.every(({ operator, version: bound }) => HOLDS[operator](compare(version, bound))));
}
