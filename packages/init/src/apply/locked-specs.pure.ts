import { PUBLISHED_IN_LOCKSTEP_WITH } from '../integrations/vitest.pure.ts';
import type { Action } from '../plan/plan.types.ts';
import { TYPESCRIPT_PACKAGE } from '../plan/typescript-policy.pure.ts';
import { specName, unionRange } from '../update/devdeps.pure.ts';
import type { LockedState } from './locked-specs.types.ts';
import { isRange, satisfies } from './semver-range.pure.ts';

const LOCK_FILE = 'package-lock.json';

const PREFIX = 'node_modules/';

const BYTE_ORDER_MARK = /^\uFEFF/;

const DECLARING_FIELDS = ['devDependencies', 'dependencies', 'optionalDependencies', 'peerDependencies'] as const;

// decision: ARCH-010 §1.5
const KEPT_WITHOUT_NOTE: ReadonlySet<string> = new Set([TYPESCRIPT_PACKAGE]);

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

function versionsUnder(packages: LockedPackages, prefix: string): [string, string][] {
  return Object.entries(packages).flatMap(([path, entry]) => {
    const name = path.startsWith(prefix) ? path.slice(prefix.length) : '';
    return name === '' || typeof entry?.version !== 'string' ? [] : [[name, entry.version]];
  });
}

export function lockedVersions(lockText: string | undefined, memberPath = ''): ReadonlyMap<string, string> {
  const packages = (parsed(lockText) as { packages?: LockedPackages } | undefined)?.packages;
  if (!isObject(packages)) return new Map();
  const nested = memberPath === '' ? [] : versionsUnder(packages, `${memberPath}/${PREFIX}`);
  return new Map([...versionsUnder(packages, PREFIX), ...nested]);
}

export function declaredNames(packageText: string | undefined): ReadonlySet<string> {
  const document = parsed(packageText);
  if (!isObject(document)) return new Set();
  const fields = DECLARING_FIELDS.map((field) => (document as Declaring)[field]);
  return new Set(fields.filter(isObject).flatMap((field) => Object.keys(field)));
}

const GLOB_TOKENS: Readonly<Record<string, string>> = { '**/': '(?:[^/]+/)*', '**': '.*', '*': '[^/]*', '?': '[^/]' };

const GLOB_TOKEN = /\*\*\/|\*\*|\*|\?|[.+^${}()|[\]\\]/g;

function globPattern(glob: string): RegExp {
  const trimmed = glob.replace(/^\.\//, '').replace(/\/+$/, '');
  return new RegExp(`^${trimmed.replace(GLOB_TOKEN, (token) => GLOB_TOKENS[token] ?? `\\${token}`)}$`);
}

function workspaceGlobs(field: unknown): unknown {
  return isObject(field) && !Array.isArray(field) ? (field as { packages?: unknown }).packages : field;
}

export function workspacesCover(packageText: string | undefined, memberPath: string): boolean {
  const workspaces = workspaceGlobs((parsed(packageText) as { workspaces?: unknown } | undefined)?.workspaces);
  if (!Array.isArray(workspaces)) return false;
  const globs = workspaces.filter((glob): glob is string => typeof glob === 'string');
  const matches = (glob: string): boolean => globPattern(glob).test(memberPath);
  const excluded = globs.filter((glob) => glob.startsWith('!')).some((glob) => matches(glob.slice(1)));
  return !excluded && globs.filter((glob) => !glob.startsWith('!')).some(matches);
}

type Pin =
  | { readonly kind: 'asShipped' }
  | { readonly kind: 'locked'; readonly name: string; readonly version: string }
  | { readonly kind: 'declaredInside'; readonly version: string | undefined }
  | { readonly kind: 'declaredOutside'; readonly name: string; readonly version: string; readonly range: string };

const AS_SHIPPED: Pin = { kind: 'asShipped' };

function heldVersion(name: string, specs: readonly string[], state: LockedState): string | undefined {
  const spec = specs.find((planned) => specName(planned) === name);
  if (spec === undefined) return state.locked.get(name);
  const pin = pinOf(spec, specs, state);
  return pin.kind === 'asShipped' ? undefined : pin.version;
}

function declaredPin(name: string, version: string | undefined, range: string): Pin {
  if (version === undefined || satisfies(version, range)) return { kind: 'declaredInside', version };
  return { kind: 'declaredOutside', name, version, range };
}

const lockstepPin = (name: string, held: string | undefined): Pin =>
  held === undefined ? AS_SHIPPED : { kind: 'locked', name, version: held };

function lockedPin(name: string, version: string | undefined, range: string): Pin {
  return version !== undefined && satisfies(version, range) ? { kind: 'locked', name, version } : AS_SHIPPED;
}

function pinOf(spec: string, specs: readonly string[], state: LockedState): Pin {
  const name = specName(spec);
  const range = unionRange(spec);
  if (range === undefined || !isRange(range)) return AS_SHIPPED;
  const version = state.locked.get(name);
  if (state.declared.has(name)) return declaredPin(name, version, range);
  const companion = PUBLISHED_IN_LOCKSTEP_WITH[name];
  if (companion === undefined) return lockedPin(name, version, range);
  return lockstepPin(name, heldVersion(companion, specs, state));
}

function installed(spec: string, specs: readonly string[], state: LockedState): string[] {
  const pin = pinOf(spec, specs, state);
  if (pin.kind === 'asShipped') return [spec];
  return pin.kind === 'locked' ? [`${pin.name}@${pin.version}`] : [];
}

export function lockedSpecs(specs: readonly string[], state: LockedState): string[] {
  return specs.flatMap((spec) => installed(spec, specs, state));
}

export function lockedInstalls(actions: readonly Action[], state: LockedState): Action[] {
  const specs = actions.flatMap((action) => (action.kind === 'installDeps' ? action.dev : []));
  return actions.flatMap((action): Action[] => {
    if (action.kind !== 'installDeps') return [action];
    const dev = action.dev.flatMap((spec) => installed(spec, specs, state));
    return dev.length === 0 ? [] : [{ ...action, dev }];
  });
}

const keepNote = ({ name, version, range }: Extract<Pin, { kind: 'declaredOutside' }>): string =>
  `keep   ${name} ${version} (${LOCK_FILE}) is outside ${range}, the range hancrafted ships; it is left as is. Run npm install -D "${name}@${range}" to move it.`;

export function keepNotes(specs: readonly string[], state: LockedState): string[] {
  return [...new Set(specs)].flatMap((spec) => {
    const pin = pinOf(spec, specs, state);
    return pin.kind === 'declaredOutside' && !KEPT_WITHOUT_NOTE.has(pin.name) ? [keepNote(pin)] : [];
  });
}
