import { specName, unionRange } from '../update/devdeps.pure.ts';
import type { LockedState } from './locked-specs.types.ts';
import { isRange, satisfies } from './semver-range.pure.ts';

const LOCK_FILE = 'package-lock.json';

const PREFIX = 'node_modules/';

const BYTE_ORDER_MARK = /^\uFEFF/;

const DECLARING_FIELDS = ['devDependencies', 'dependencies', 'optionalDependencies', 'peerDependencies'] as const;

type LockedPackages = Readonly<Record<string, { readonly version?: unknown } | undefined>>;

type Declaring = Partial<Record<(typeof DECLARING_FIELDS)[number], unknown>>;

function parsed(text: string | undefined): unknown {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text.replace(BYTE_ORDER_MARK, ''));
  } catch {
    return undefined;
  }
}

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

export function lockedVersions(lockText: string | undefined): ReadonlyMap<string, string> {
  const packages = (parsed(lockText) as { packages?: LockedPackages } | undefined)?.packages;
  if (!isObject(packages)) return new Map();
  return new Map(
    Object.entries(packages).flatMap(([path, entry]) => {
      const name = path.startsWith(PREFIX) ? path.slice(PREFIX.length) : '';
      const nested = name === '' || name.includes(`/${PREFIX}`);
      return nested || typeof entry?.version !== 'string' ? [] : [[name, entry.version] as const];
    }),
  );
}

export function declaredNames(packageText: string | undefined): ReadonlySet<string> {
  const document = parsed(packageText);
  if (!isObject(document)) return new Set();
  const fields = DECLARING_FIELDS.map((field) => (document as Declaring)[field]);
  return new Set(fields.filter(isObject).flatMap((field) => Object.keys(field)));
}

type Pin =
  | { readonly kind: 'asShipped' }
  | { readonly kind: 'locked'; readonly name: string; readonly version: string }
  | { readonly kind: 'declaredOutside'; readonly name: string; readonly version: string; readonly range: string };

function pinOf(spec: string, { locked, declared }: LockedState): Pin {
  const name = specName(spec);
  const range = unionRange(spec);
  const version = locked.get(name);
  if (range === undefined || version === undefined || !isRange(range)) return { kind: 'asShipped' };
  if (satisfies(version, range)) return { kind: 'locked', name, version };
  return declared.has(name) ? { kind: 'declaredOutside', name, version, range } : { kind: 'asShipped' };
}

export function lockedSpecs(specs: readonly string[], state: LockedState): string[] {
  return specs.flatMap((spec) => {
    const pin = pinOf(spec, state);
    if (pin.kind === 'declaredOutside') return [];
    return [pin.kind === 'locked' ? `${pin.name}@${pin.version}` : spec];
  });
}

const keepNote = ({ name, version, range }: Extract<Pin, { kind: 'declaredOutside' }>): string =>
  `keep   ${name} ${version} (${LOCK_FILE}) is outside ${range}, the range hancrafted ships; it is left as is. Run npm install -D "${name}@${range}" to move it.`;

export function keepNotes(specs: readonly string[], state: LockedState): string[] {
  return [...new Set(specs)].flatMap((spec) => {
    const pin = pinOf(spec, state);
    return pin.kind === 'declaredOutside' ? [keepNote(pin)] : [];
  });
}
